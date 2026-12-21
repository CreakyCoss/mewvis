#![allow(dead_code)]
// Frozen pre-migration Rust schema/migrations, used only for storage compatibility tests.
mod db {
    pub mod sqlite { include!(concat!(env!("CARGO_MANIFEST_DIR"), "/../../support/legacy-rust/db/sqlite.rs")); }
    pub mod schema { include!(concat!(env!("CARGO_MANIFEST_DIR"), "/../../support/legacy-rust/db/schema.rs")); }
    pub mod migrations {
        pub mod version { include!(concat!(env!("CARGO_MANIFEST_DIR"), "/../../support/legacy-rust/db/migrations/version.rs")); }
        pub mod config { include!(concat!(env!("CARGO_MANIFEST_DIR"), "/../../support/legacy-rust/db/migrations/config.rs")); }
    }
}
use rusqlite::{Connection,types::ValueRef};
use std::io::{self,Read,Write};
fn main() {
    let args: Vec<_> = std::env::args().collect();
    if args[1] == "lock" {
        let file = std::fs::OpenOptions::new().read(true).write(true).create(true).truncate(false).open(&args[2]).unwrap();
        if file.try_lock().is_err() {std::process::exit(2);}
        println!("locked");io::stdout().flush().unwrap();
        io::stdin().read_to_end(&mut Vec::new()).unwrap();
        return;
    }
    let conn = Connection::open(&args[2]).unwrap();
    match args[1].as_str() {
        "config" => {
            let fresh = !db::sqlite::database_has_user_tables(&conn).unwrap();
            db::schema::create_config_schema(&conn).unwrap();
            db::migrations::config::run_config_migrations(&conn,fresh).unwrap();
            db::schema::validate_config_schema(&conn).unwrap();
        }
        "exec" => {conn.execute_batch(&args[3]).unwrap();}
        "query" => {
            let mut stmt = conn.prepare(&args[3]).unwrap();
            let names = stmt.column_names().into_iter().map(str::to_string).collect::<Vec<_>>();
            let result = stmt.query_map([],|row| {
                let mut object=serde_json::Map::new();
                for (i,name) in names.iter().enumerate() {
                    let value = match row.get_ref(i)? {
                        ValueRef::Null => serde_json::Value::Null,
                        ValueRef::Integer(v) => serde_json::json!(v),
                        ValueRef::Real(v) => serde_json::json!(v),
                        ValueRef::Text(v) => serde_json::json!(String::from_utf8_lossy(v)),
                        ValueRef::Blob(v) => serde_json::json!(v),
                    };object.insert(name.clone(),value);
                }
                Ok(serde_json::Value::Object(object))
            }).unwrap().collect::<Result<Vec<_>,_>>().unwrap();
            println!("{}",serde_json::to_string(&result).unwrap());
        }
        _ => panic!("unknown command")
    }
}
