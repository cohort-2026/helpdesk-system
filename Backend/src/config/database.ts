import { Pool } from "pg";
import dotenv from "dotenv";

dotenv.config();

const configuredPoolMax = Number(process.env.DB_POOL_MAX);
const poolMax =
    Number.isSafeInteger(configuredPoolMax) && configuredPoolMax > 0
        ? configuredPoolMax
        : process.env.VERCEL === "1"
            ? 1
            : 10;

export const pool = new Pool({
    user: process.env.DB_USER,
    host: process.env.DB_HOST,
    database: process.env.DB_DATABASE,
    password: process.env.DB_PASSWORD,
    port: parseInt(process.env.DB_PORT || "26131"),
    max: poolMax,
      ssl: process.env.DB_HOST === 'localhost' ? false : {
         rejectUnauthorized: false
      }
})


export const query = (text: string, params?: any[]) => pool.query(text, params)

export const testDbConnection = async () => {
    try{
        const client = await pool.connect();
        console.log("Database connection successful");
        client.release();
    }
    catch (error) {
        console.error("Database connection failed:", error);
        process.exit(1)
    }
}