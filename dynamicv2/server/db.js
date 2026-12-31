import pkg from 'pg';

const {Pool} = pkg;

export const pool = new Pool({
    user : 'postgres',
    host : 'localhost',
    database : 'veneer_inventory',
    Port : 5432,
    password : '1212'
})