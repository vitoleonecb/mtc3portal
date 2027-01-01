import mysql from '../../node_modules/mysql2/promise.js';
export default {...mysql,createPool(config){
 if(!process.env.N010_MYSQL_SOCKET || !/^n010_audit_[a-f0-9]+$/.test(process.env.DB_DATABASE))throw new Error('Disposable database required');
 return mysql.createPool({...config,host:undefined,socketPath:process.env.N010_MYSQL_SOCKET,user:'root',password:'',database:process.env.DB_DATABASE});
}};
