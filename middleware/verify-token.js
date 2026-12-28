import "dotenv/config";

import { createRemoteJWKSet, jwtVerify } from "jose";

// Better Auth public key endpoint
const JWKS = createRemoteJWKSet(
    new URL(process.env.AUTH_JWKS_URL)
);

// Verify authenticated user
export async function verifyToken(req, res, next) {
    try {
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith("Bearer ")) {
            return res.status(401).json({
                success: false,
                message: "Authentication token is required",
            });
        }

        const token = authHeader.split(" ")[1];

        const { payload } = await jwtVerify(token, JWKS, {
            issuer: process.env.AUTH_ISSUER,
            audience: process.env.BETTER_AUTH_URL,
        });

        req.user = {
            id: payload.id || payload.sub,
            email: payload.email,
            role: payload.role,
        };

        next();
    } catch (error) {
        console.error("JWT verification failed:", error.message);

        return res.status(401).json({
            success: false,
            message: "Invalid or expired authentication token",
        });
    }
}