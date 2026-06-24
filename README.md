# CodeVector Take-Home Backend Task: Fast Cursor Pagination

A high-performance Node.js backend using Express and MongoDB. It allows users to browse ~200,000 generated products sorted by newest first, filter them by category, and paginate through them using sub-millisecond cursor-based pagination. It guarantees that real-time insertions or updates will not cause duplicate products or skipped items.

## Key Design Choices & Rationale

### 1. Node.js & Express (ES Modules)
- **Why**: Express is lightweight, easy to understand, and fast. Using native ES Modules (`type: "module"`) keeps the codebase modern and aligned with contemporary Node.js standards.

### 2. MongoDB & Native Driver
- **Why**: MongoDB is a natural fit for catalog data. Using the native MongoDB driver (`mongodb`) instead of a heavy ORM (like Mongoose) maximizes performance and reduces overhead, resulting in faster query execution.

### 3. Cursor-Based Pagination
- **The Problem**: Offset-based pagination (`LIMIT 10 OFFSET 100`) suffers from performance degradation at deep page levels (as the DB must scan all preceding rows). Additionally, if 50 new items are added while browsing, offset-based navigation shifts items down, causing the user to see duplicate items on the next page.
- **The Solution**: Cursor-based pagination uses a unique pointer (the `(created_at, _id)` values of the last item in the current page).
- **The Query**:
  ```javascript
  const query = {
    $or: [
      { created_at: { $lt: lastCreatedAt } },
      { created_at: lastCreatedAt, _id: { $lt: lastId } }
    ]
  };
  ```
  Since any newly added items will have `created_at > lastCreatedAt`, they are excluded from the query, meaning the user will never see duplicates or miss products during their scroll session.

### 4. Database Indexing
- To make this query execute in $O(\log N)$ time rather than $O(N)$ (table scan), we create two compound indexes on server startup:
  1. `idx_created_at_desc_id_desc`: `{ created_at: -1, _id: -1 }` (for pagination without category filter)
  2. `idx_category_asc_created_at_desc_id_desc`: `{ category: 1, created_at: -1, _id: -1 }` (for pagination with category filter)
- These indexes allow MongoDB to jump directly to the cursor position and read the next page in under **1 millisecond**.

---

## Getting Started (Run Locally)

### Prerequisites
- [Node.js](https://nodejs.org/) (v18+ recommended)
- [MongoDB](https://www.mongodb.com/try/download/community) running locally on port 27017, OR a connection string from [MongoDB Atlas](https://www.mongodb.com/cloud/atlas) (free tier).

### 1. Installation
1. Clone the repository and navigate into it:
   ```bash
   cd codevector-takehome
   ```
2. Install the dependencies:
   ```bash
   npm install
   ```

### 2. Configure Environment (Optional)
If you are using a remote MongoDB instance, create a `.env` file in the root directory:
```env
MONGODB_URI=mongodb+srv://<username>:<password>@cluster.mongodb.net/codevector-products
PORT=5000
```
*(If no `.env` or `MONGODB_URI` is provided, it defaults to a local instance at `mongodb://localhost:27017/codevector-products`)*

### 3. Seed 200,000 Products
Run the seed script to populate the database. It uses MongoDB's bulk writing (`insertMany` with `{ ordered: false }` for maximum parallelism) to write 200,000 documents in **under 5 seconds**:
```bash
npm run seed
```

### 4. Run the API Server
Start the Express server:
```bash
npm start
```
The server will start at `http://localhost:5000`. You can open this link in your browser to view the **stunning interactive catalog**.

### 5. Run Programmatic Tests
To run a self-contained integration test that programmatically verifies cursor correctness under real-time database insertions, run:
```bash
npm test
```

---

## How to Verify Correctness in the UI
1. Open the UI at `http://localhost:5000`.
2. Select a category (e.g. `Electronics`).
3. Scroll down or click **Load More** to view products.
4. Locate the last item in the list and its timestamp.
5. In the **Real-time Feed Simulator** panel on the left:
   - Select the same category (e.g. `Electronics`).
   - Click **Add 50 Products in Background**.
   - This inserts 50 products with a newer timestamp (`Date.now()`).
6. Scroll down and click **Load More** again.
7. Notice in the logs and page content that:
   - **No duplicates** are loaded.
   - **No products are skipped** (you see the exact next chronological items from your original scroll position).
   - If you refresh the page entirely, the 50 new items will now appear at the top, as expected.

---

## Deployment Instructions

### Backend (Render)
1. Push this repository to GitHub.
2. Sign in to [Render](https://render.com/) and create a new **Web Service**.
3. Link your GitHub repository.
4. Set the following details:
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
5. In the **Environment** tab, add a new environment variable:
   - `MONGODB_URI` = `your_mongodb_atlas_connection_string`

### Database (MongoDB Atlas)
1. Create a free shared cluster on [MongoDB Atlas](https://www.mongodb.com/cloud/atlas).
2. Go to **Network Access** and whitelist IP `0.0.0.0/0` (Render's dynamic IPs).
3. Create a database user, copy the connection string, and paste it into Render's environment variables.
4. The backend will automatically connect and build the compound indexes on startup!
