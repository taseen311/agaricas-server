import express from "express";
import { ObjectId } from "mongodb";
import { randomUUID } from "crypto";
import { getDB } from "../config/db.js";
import { verifyToken } from "../middleware/verify-token.js";
import { verifyRole } from "../middleware/verify-role.js";

const router = express.Router();

const isLive = process.env.SSLCOMMERZ_IS_LIVE === "true";

const gatewayBase = isLive
    ? "https://securepay.sslcommerz.com"
    : "https://sandbox.sslcommerz.com";

const serverURL = process.env.SERVER_URL || "https://agaricas-server.vercel.app";
const clientURL = process.env.CLIENT_URL || "https://agaricas-clientagaricas-cloud-kitch.vercel.app";

const credentialsReady = () =>
    Boolean(
        process.env.SSLCOMMERZ_STORE_ID &&
        process.env.SSLCOMMERZ_STORE_PASSWORD
    );

console.log("SSLCOMMERZ CONFIG CHECK:", {
    storeId: process.env.SSLCOMMERZ_STORE_ID,
    passwordLoaded: Boolean(process.env.SSLCOMMERZ_STORE_PASSWORD),
    passwordLength: process.env.SSLCOMMERZ_STORE_PASSWORD?.length,
    isLive: process.env.SSLCOMMERZ_IS_LIVE,
});

const sameAmount = (a, b) =>
    Number(Number(a).toFixed(2)) === Number(Number(b).toFixed(2));

// Validate payment directly with SSLCOMMERZ
async function validateWithGateway(valId) {
    const params = new URLSearchParams({
        val_id: valId,
        store_id: process.env.SSLCOMMERZ_STORE_ID,
        store_passwd: process.env.SSLCOMMERZ_STORE_PASSWORD,
        format: "json",
    });

    const response = await fetch(
        `${gatewayBase}/validator/api/validationserverAPI.php?${params}`
    );

    if (!response.ok) {
        throw new Error("SSLCOMMERZ validation request failed");
    }

    return response.json();
}

// Verify gateway response and update booking exactly once
async function confirmPayment(callbackData) {
    const { tran_id, val_id } = callbackData;

    if (!tran_id || !val_id) {
        throw new Error("Transaction ID or validation ID is missing");
    }

    const db = getDB();
    const transactions = db.collection("transactions");
    const bookings = db.collection("bookings");

    const transaction = await transactions.findOne({ tranId: tran_id });

    if (!transaction) {
        throw new Error("Transaction not found");
    }

    if (transaction.status === "success") {
        return { alreadyPaid: true, transaction };
    }

    const validation = await validateWithGateway(val_id);

    if (
        !["VALID", "VALIDATED"].includes(validation.status) ||
        validation.tran_id !== transaction.tranId ||
        validation.currency !== "BDT" ||
        !sameAmount(validation.amount, transaction.amount) ||
        validation.risk_level !== "0"
    ) {
        throw new Error("Payment verification failed");
    }

    const bookingId = new ObjectId(transaction.bookingId);

    const bookingUpdate = await bookings.updateOne(
        {
            _id: bookingId,
            userId: transaction.userId,
            paymentStatus: { $ne: "paid" },
        },
        {
            $set: {
                paymentStatus: "paid",
                paidAt: new Date(),
                updatedAt: new Date(),
            },
        }
    );

    if (bookingUpdate.modifiedCount === 0) {
        const existingBooking = await bookings.findOne({
            _id: bookingId,
            userId: transaction.userId,
            paymentStatus: "paid",
        });

        if (!existingBooking) {
            throw new Error("Booking could not be updated");
        }
    }

    await transactions.updateOne(
        { tranId: tran_id, status: { $ne: "success" } },
        {
            $set: {
                status: "success",
                validationId: validation.val_id,
                bankTransactionId: validation.bank_tran_id || null,
                cardType: validation.card_type || null,
                validatedAt: new Date(),
                gatewayResponse: {
                    status: validation.status,
                    riskLevel: validation.risk_level,
                },
                updatedAt: new Date(),
            },
        }
    );

    return { alreadyPaid: false };
}

// Start an online payment
router.post(
    "/initiate/:bookingId",
    verifyToken,
    verifyRole("customer"),
    async (req, res) => {
        try {
            if (!credentialsReady()) {
                return res.status(500).json({
                    success: false,
                    message: "Payment gateway credentials are missing",
                });
            }

            const { bookingId } = req.params;

            if (!ObjectId.isValid(bookingId)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid booking ID",
                });
            }

            const db = getDB();

            const booking = await db.collection("bookings").findOne({
                _id: new ObjectId(bookingId),
                userId: req.user.id,
            });

            if (!booking) {
                return res.status(404).json({
                    success: false,
                    message: "Booking not found",
                });
            }

            if (booking.status !== "completed") {
                return res.status(400).json({
                    success: false,
                    message: "Payment is available after service completion",
                });
            }

            if (booking.paymentStatus === "paid") {
                return res.status(409).json({
                    success: false,
                    message: "This booking has already been paid",
                });
            }

            const amount = Number(booking.estimatedTotal);

            if (!Number.isFinite(amount) || amount < 10 || amount > 500000) {
                return res.status(400).json({
                    success: false,
                    message: "Payment amount must be between BDT 10 and BDT 500,000",
                });
            }

            const tranId = `AG-${randomUUID().replace(/-/g, "").slice(0, 24)}`;
            const now = new Date();

            await db.collection("transactions").insertOne({
                tranId,
                bookingId: booking._id.toString(),
                userId: req.user.id,
                userEmail: req.user.email,
                amount,
                currency: "BDT",
                paymentMethod: "SSLCOMMERZ",
                status: "pending",
                createdAt: now,
                updatedAt: now,
            });

            const params = new URLSearchParams({
                store_id: process.env.SSLCOMMERZ_STORE_ID,
                store_passwd: process.env.SSLCOMMERZ_STORE_PASSWORD,
                total_amount: amount.toFixed(2),
                currency: "BDT",
                tran_id: tranId,

                success_url: `${serverURL}/api/payments/${tranId}/success`,
                fail_url: `${serverURL}/api/payments/${tranId}/fail`,
                cancel_url: `${serverURL}/api/payments/${tranId}/cancel`,
                ipn_url: `${serverURL}/api/payments/ipn`,

                cus_name: booking.name,
                cus_email: booking.email,
                cus_add1: booking.location,
                cus_city: "Bangladesh",
                cus_country: "Bangladesh",
                cus_phone: booking.phone,

                shipping_method: "NO",
                product_name: booking.packageName || "Catering Service",
                product_category: "Catering",
                product_profile: "general",

                value_a: booking._id.toString(),
            });

            const gatewayResponse = await fetch(
                `${gatewayBase}/gwprocess/v4/api.php`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/x-www-form-urlencoded",
                    },
                    body: params,
                }
            );

            const gatewayData = await gatewayResponse.json();
            if (
                !gatewayResponse.ok ||
                gatewayData.status !== "SUCCESS" ||
                !gatewayData.GatewayPageURL
            ) {
                console.error("SSLCOMMERZ Session Creation Failed:", {
                    httpStatus: gatewayResponse.status,
                    gatewayStatus: gatewayData.status,
                    failedReason: gatewayData.failedreason,
                    gatewayResponse: gatewayData,
                });

                await db.collection("transactions").updateOne(
                    { tranId },
                    {
                        $set: {
                            status: "failed",
                            failureReason:
                                gatewayData.failedreason || "Session creation failed",
                            updatedAt: new Date(),
                        },
                    }
                );

                return res.status(502).json({
                    success: false,
                    message: "Unable to start payment session",
                });
            }

            await db.collection("transactions").updateOne(
                { tranId },
                {
                    $set: {
                        sessionKey: gatewayData.sessionkey || null,
                        updatedAt: new Date(),
                    },
                }
            );

            return res.status(200).json({
                success: true,
                message: "Payment session created",
                data: {
                    paymentUrl: gatewayData.GatewayPageURL,
                    tranId,
                },
            });
        } catch (error) {
            console.error("Payment initiation error:", error);

            return res.status(500).json({
                success: false,
                message: "Failed to initiate payment",
            });
        }
    }
);

// Success callback: never trust callback data without validation
router.post("/:tranId/success", async (req, res) => {
    try {
        const result = await confirmPayment({
            ...req.body,
            tran_id: req.params.tranId,
        });

        return res.redirect(
            `${clientURL}/dashboard/customer?payment=${result.alreadyPaid ? "already-paid" : "success"
            }`
        );
    } catch (error) {
        console.error("Payment success callback error:", error);

        return res.redirect(
            `${clientURL}/dashboard/customer?payment=verification-failed`
        );
    }
});

// Failed payment callback
router.post("/:tranId/fail", async (req, res) => {
    try {
        await getDB().collection("transactions").updateOne(
            { tranId: req.params.tranId, status: "pending" },
            {
                $set: {
                    status: "failed",
                    updatedAt: new Date(),
                },
            }
        );
    } catch (error) {
        console.error("Payment failure callback error:", error);
    }

    return res.redirect(`${clientURL}/dashboard/customer?payment=failed`);
});

// Cancelled payment callback
router.post("/:tranId/cancel", async (req, res) => {
    try {
        await getDB().collection("transactions").updateOne(
            { tranId: req.params.tranId, status: "pending" },
            {
                $set: {
                    status: "cancelled",
                    updatedAt: new Date(),
                },
            }
        );
    } catch (error) {
        console.error("Payment cancellation callback error:", error);
    }

    return res.redirect(`${clientURL}/dashboard/customer?payment=cancelled`);
});

// IPN: gateway notification, independently validated before updating
router.post("/ipn", async (req, res) => {
    try {
        await confirmPayment(req.body);

        return res.status(200).send("IPN processed");
    } catch (error) {
        console.error("Payment IPN error:", error);

        return res.status(400).send("IPN validation failed");
    }
});

// Customer payment history
router.get(
    "/my",
    verifyToken,
    verifyRole("customer"),
    async (req, res) => {
        try {
            const transactions = await getDB()
                .collection("transactions")
                .find({ userId: req.user.id })
                .sort({ createdAt: -1 })
                .limit(100)
                .toArray();

            return res.status(200).json({
                success: true,
                data: transactions,
            });
        } catch (error) {
            console.error("Payment history error:", error);

            return res.status(500).json({
                success: false,
                message: "Failed to fetch payment history",
            });
        }
    }
);

// All payment transactions - Admin and Catering Managers
router.get(
    "/",
    verifyToken,
    verifyRole("admin", "manager", "catering_manager"),
    async (req, res) => {
        try {
            const { status } = req.query;
            const filter = {};

            if (status && ["pending", "success", "failed", "cancelled"].includes(status)) {
                filter.status = status;
            }

            const transactions = await getDB()
                .collection("transactions")
                .find(filter)
                .sort({ createdAt: -1 })
                .limit(200)
                .toArray();

            return res.status(200).json({
                success: true,
                data: transactions,
            });
        } catch (error) {
            console.error("Fetch all transactions error:", error);

            return res.status(500).json({
                success: false,
                message: "Failed to fetch transactions",
            });
        }
    }
);

export default router;