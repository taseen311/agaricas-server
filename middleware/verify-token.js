import "dotenv/config";

import { createRemoteJWKSet, jwtVerify } from "jose";

// Lazily initialize Better Auth JWKS client so missing env vars don't crash startup
let jwks;
let jwksUrl;

function getJWKS() {
    const currentUrl = process.env.AUTH_JWKS_URL;

    if (!currentUrl) {
        throw new Error("AUTH_JWKS_URL is missing from environment variables");
    }

    if (!jwks || jwksUrl !== currentUrl) {
        jwks = createRemoteJWKSet(new URL(currentUrl));
        jwksUrl = currentUrl;
    }

    return jwks;
}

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

        const { payload } = await jwtVerify(token, getJWKS(), {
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