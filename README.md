# Node.js + Express + MongoDB with Docker Compose

[← Back to all guides: It Works On My Container](https://github.com/7thQuark/it-works-on-my-container)

Build a small task API: add, list and delete tasks, stored in MongoDB. Docker runs both the app and the database, so you only need Docker installed.

**You'll end up with:**

```
node-express-mongodb/
├── app.js               # the Express app
├── package.json         # Node packages
├── package-lock.json    # exact package versions
├── Dockerfile           # how to build the app image
├── docker-compose.yml   # runs the app + database together
├── .env                 # your passwords (never commit this)
└── .gitignore
```

## 1. Make the project folder

```bash
mkdir node-express-mongodb && cd node-express-mongodb
```

## 2. Node packages

Express is the web framework; `mongodb` is the official driver.

Copy into **`package.json`**:

```json
{
  "name": "tasks-api",
  "version": "1.0.0",
  "private": true,
  "main": "app.js",
  "scripts": {
    "start": "node app.js"
  },
  "dependencies": {
    "express": "^4.21.2",
    "mongodb": "^6.12.0"
  }
}
```

## 3. Lock file

`package-lock.json` is generated. Skip Node on your machine and let Docker make it:

```bash
docker run --rm -v "$PWD":/src -w /src node:20-alpine npm install --package-lock-only
```

If you have Node installed, run `npm install` instead.

## 4. The app

Connects to MongoDB and serves four routes. MongoDB has no auto-increment numbers, so a task's `id` is its **ObjectId as a string** (e.g. `"665f1c2e9b1e8a3f4c2d7a10"`); use that string in `DELETE /tasks/<id>`.

Copy into **`app.js`**:

```javascript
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
```

## 5. Routes

| Route | Does |
|---|---|
| `GET /` | Welcome message |
| `GET /tasks` | List all tasks |
| `POST /tasks` | Add a task: `{"title": "..."}` |
| `DELETE /tasks/<id>` | Delete a task |

## 6. The Dockerfile

Builds an image with Node 20, your packages (installed from the lock file) and your code.

Copy into **`Dockerfile`**:

```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY app.js .
EXPOSE 3000
CMD ["node", "app.js"]
```

## 7. Docker Compose

Runs two containers: `db` (MongoDB 7) and `web` (your app). The app waits for the database healthcheck, and is reachable on port **8003**.

Copy into **`docker-compose.yml`**:

```yaml
services:
  db:
    image: mongo:7
    environment:
      MONGO_INITDB_ROOT_USERNAME: ${DB_USER}
      MONGO_INITDB_ROOT_PASSWORD: ${DB_PASSWORD}
    volumes:
      - db_data:/data/db   # keeps the data when containers are recreated
    healthcheck:
      test: ["CMD", "mongosh", "--quiet", "--eval", "db.adminCommand('ping')"]
      interval: 3s
      timeout: 5s
      retries: 20

  web:
    build: .
    ports:
      - "8003:3000"
    environment:
      DB_HOST: db
      DB_NAME: ${DB_NAME}
      DB_USER: ${DB_USER}
      DB_PASSWORD: ${DB_PASSWORD}
    depends_on:
      db:
        condition: service_healthy   # wait until MongoDB is ready
    restart: on-failure

volumes:
  db_data:
```

## 8. Passwords

Compose reads these from `.env`. Pick your own values.

Copy into **`.env`**:

```
DB_NAME=tasks
DB_USER=app
DB_PASSWORD=change-me
```

Keep it out of git. Copy into **`.gitignore`**:

```
.env
node_modules/
```

> This repo ships `.env.example` instead. Start with `cp .env.example .env`.

## 9. Run it

```bash
docker compose up --build
```

Wait for `listening on :3000`, then open <http://localhost:8003>.

## 10. Try it

```bash
# add a task
curl -X POST localhost:8003/tasks -H "Content-Type: application/json" -d '{"title":"Buy milk"}'

# list tasks
curl localhost:8003/tasks

# delete a task (use the id from the list)
curl -X DELETE localhost:8003/tasks/<id>
```

## Stop and clean up

| Command | Does |
|---|---|
| `Ctrl+C` | Stop |
| `docker compose down` | Remove containers (data kept) |
| `docker compose down -v` | Remove containers **and** the database data |
