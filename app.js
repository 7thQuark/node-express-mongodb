const express = require("express");
const { MongoClient, ObjectId } = require("mongodb");

const app = express();
app.use(express.json());

const user = encodeURIComponent(process.env.DB_USER);
const password = encodeURIComponent(process.env.DB_PASSWORD);
const client = new MongoClient(
  `mongodb://${user}:${password}@${process.env.DB_HOST || "db"}:27017/?authSource=admin`
);
let tasks;

// Wrap async handlers so a database error becomes a 500 instead of a hang.
const wrap = (fn) => (req, res) =>
  fn(req, res).catch((err) => {
    console.error(err);
    res.status(500).json({ error: "server error" });
  });

app.get("/", (req, res) => res.send("Welcome to the Express Application."));

app.get(
  "/tasks",
  wrap(async (req, res) => {
    const docs = await tasks.find().sort({ _id: 1 }).toArray();
    res.json(docs.map((d) => ({ id: d._id.toString(), title: d.title })));
  })
);

app.post(
  "/tasks",
  wrap(async (req, res) => {
    const title = req.body && req.body.title;
    if (!title || typeof title !== "string") {
      return res.status(400).json({ error: "title is required" });
    }
    const result = await tasks.insertOne({ title });
    res.status(201).json({ id: result.insertedId.toString(), title });
  })
);

app.delete(
  "/tasks/:id",
  wrap(async (req, res) => {
    if (ObjectId.isValid(req.params.id)) {
      await tasks.deleteOne({ _id: new ObjectId(req.params.id) });
    }
    res.status(204).end();
  })
);

async function main() {
  await client.connect();
  tasks = client.db(process.env.DB_NAME).collection("tasks");
  app.listen(3000, () => console.log("listening on :3000"));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
