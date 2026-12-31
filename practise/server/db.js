    import pkg from "pg";
    const { Pool } = pkg;

    export const pool = new Pool({
    user: "postgres",
    host: "localhost",
    database: "veneer_inventory",
    password: "1212",
    port: 5432,
    });