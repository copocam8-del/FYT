import "dotenv/config";

// Los tests SIEMPRE usan la base de datos de pruebas, nunca la de desarrollo.
const testUrl = process.env.TEST_DATABASE_URL;
if (!testUrl) throw new Error("Falta TEST_DATABASE_URL en .env (ver .env.example)");
process.env.DATABASE_URL = testUrl;
