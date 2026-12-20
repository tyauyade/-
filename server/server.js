const express = require("express"), cors = require("cors"), mysql = require("mysql2/promise");
const app = express(); app.use(cors({origin: "https://<ユーザー名>.github.io"})); app.use(express.json());
const db = mysql.createPool({host: process.env.DB_HOST, user: process.env.DB_USER,
  password: process.env.DB_PASS, database: process.env.DB_NAME});

app.get("/presets", async (_, res) => res.json((await db.query("SELECT id,name FROM presets ORDER BY id DESC"))[0]));
app.get("/presets/:id", async (req, res) => {
  const [r] = await db.query("SELECT name,params FROM presets WHERE id=?", [req.params.id]);
  r[0] ? res.json(r[0]) : res.sendStatus(404);
});
app.post("/presets", async (req, res) => {
  const {name, params} = req.body;
  if (!name || typeof params !== "object") return res.sendStatus(400);
  await db.query("INSERT INTO presets(name,params) VALUES(?,?)", [name.slice(0,100), JSON.stringify(params)]);
  res.sendStatus(201);
});
app.listen(3000);