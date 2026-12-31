import pkg from 'pg';
const {Pool} = pkg;

export const pool = new Pool({
    user : 'postgres',
    host : 'localhost',
    port : 5432,
    database : 'veneer_inventory',
    password : '1212'
})