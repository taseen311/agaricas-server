
import dotenv from "dotenv";

dotenv.config();

import { MongoClient } from "mongodb";

const uri = process.env.MONGODB_URI;

if (!uri) {
    throw new Error("MONGODB_URI is missing from environment variables");
}

const client = new MongoClient(uri);

let database;

export async function connectToMongoDB() {
    try {
        await client.connect();

        database = client.db(process.env.DB_NAME);

        console.log("Successfully connected to MongoDB!");

        return database;
    } catch (error) {
        console.error("MongoDB connection failed:", error);
        throw error;
    }
}

export function getDB() {
    if (!database) {
        throw new Error("Database is not connected yet!");
    }

    return database;
}

export async function disconnectFromMongoDB() {
    await client.close();
}

