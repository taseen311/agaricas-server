import "dotenv/config";
import { MongoClient } from "mongodb";

let client;
let database;
let connectionPromise;

export async function connectToMongoDB() {
    if (database) {
        return database;
    }

    const uri = process.env.MONGODB_URI;

    if (!uri) {
        throw new Error("MONGODB_URI is missing from environment variables");
    }

    if (!connectionPromise) {
        client = new MongoClient(uri);
        connectionPromise = client
            .connect()
            .then(() => {
                database = client.db(process.env.DB_NAME);
                console.log("Successfully connected to MongoDB!");
                return database;
            })
            .catch((error) => {
                connectionPromise = null;
                console.error("MongoDB connection failed:", error);
                throw error;
            });
    }

    return connectionPromise;
}

export function getDB() {
    if (!database) {
        throw new Error("Database is not connected yet!");
    }

    return database;
}

export async function disconnectFromMongoDB() {
    if (client) {
        await client.close();
        client = null;
        database = null;
        connectionPromise = null;
    }
}

