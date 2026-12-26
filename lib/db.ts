import postgres from "postgres";
const connectionString = process.env.DATABASE_URL;
const globalForSql = globalThis as unknown as { veltoSql?: ReturnType<typeof postgres> };
export const sql = globalForSql.veltoSql ?? (connectionString ? postgres(connectionString,{max:5,idle_timeout:20,connect_timeout:10,prepare:false,ssl:"require"}) : null);
if(process.env.NODE_ENV!=="production" && sql) globalForSql.veltoSql=sql;
export function databaseConfigured(){return Boolean(sql);}