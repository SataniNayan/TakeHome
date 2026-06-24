import express from 'express';
import cors from 'cors';
import { ObjectId } from 'mongodb';
import { connectDb } from './db.js';

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

// Serve frontend static files
app.use(express.static('public'));

// Basic logger middleware
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl} - ${res.statusCode} (${duration}ms)`);
  });
  next();
});

// GET /api/products - Paginated products with optional category filter
app.get('/api/products', async (req, res) => {
  try {
    const db = await connectDb();
    const productsCollection = db.collection('products');

    // 1. Parse filter parameters
    const category = req.query.category;
    
    // 2. Parse pagination limit
    let limit = parseInt(req.query.limit, 10);
    if (isNaN(limit) || limit <= 0) {
      limit = 20; // Default limit
    } else if (limit > 100) {
      limit = 100; // Cap at 100 for safety
    }

    // 3. Build query and apply cursor if present
    const query = {};
    if (category) {
      query.category = category;
    }

    if (req.query.cursor) {
      try {
        // Decode cursor from Base64
        const decodedString = Buffer.from(req.query.cursor, 'base64').toString('utf8');
        const [createdAtStr, idStr] = JSON.parse(decodedString);
        
        const cursorCreatedAt = new Date(createdAtStr);
        const cursorId = new ObjectId(idStr);

        // Cursor-based pagination filter:
        // Items must be older than cursorCreatedAt, or if equal, have a smaller ObjectId.
        // This query matches the compound indexes:
        // - Without category: { created_at: -1, _id: -1 }
        // - With category: { category: 1, created_at: -1, _id: -1 }
        query.$or = [
          { created_at: { $lt: cursorCreatedAt } },
          { created_at: cursorCreatedAt, _id: { $lt: cursorId } }
        ];
      } catch (err) {
        return res.status(400).json({ error: 'Invalid cursor encoding.' });
      }
    }

    // 4. Fetch items. We fetch limit + 1 items to determine if there is a next page.
    const products = await productsCollection
      .find(query)
      .sort({ created_at: -1, _id: -1 })
      .limit(limit + 1)
      .toArray();

    // 5. Check if next page exists and extract next cursor
    let nextCursor = null;
    const hasMore = products.length > limit;
    
    if (hasMore) {
      // Remove the extra (limit + 1)-th item from output
      products.pop();
      const lastItem = products[products.length - 1];
      
      // Serialize the cursor: [created_at_iso, _id_hex]
      const cursorPayload = [lastItem.created_at.toISOString(), lastItem._id.toHexString()];
      nextCursor = Buffer.from(JSON.stringify(cursorPayload)).toString('base64');
    }

    res.json({
      products,
      next_cursor: nextCursor
    });

  } catch (error) {
    console.error('Error fetching products:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// GET /api/categories - Distinct list of categories for dropdown filters
app.get('/api/categories', async (req, res) => {
  try {
    const db = await connectDb();
    const productsCollection = db.collection('products');
    
    // Using distinct works well with the category index we created
    const categories = await productsCollection.distinct('category');
    
    res.json({ categories: categories.sort() });
  } catch (error) {
    console.error('Error fetching categories:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// POST /api/products - Create a new product (or simulate batch creations)
// Useful for showing correctness under real-time additions
app.post('/api/products', async (req, res) => {
  try {
    const { name, category, price, count } = req.body;
    const db = await connectDb();
    const productsCollection = db.collection('products');

    const insertCount = parseInt(count, 10) || 1;
    
    if (insertCount === 1) {
      if (!name || !category || typeof price !== 'number') {
        return res.status(400).json({ error: 'Missing required fields: name (string), category (string), price (number)' });
      }

      const newProduct = {
        name,
        category,
        price,
        created_at: new Date(),
        updated_at: new Date()
      };

      const result = await productsCollection.insertOne(newProduct);
      return res.status(201).json({
        message: 'Product created successfully',
        product: { _id: result.insertedId, ...newProduct }
      });
    }

    // Batch insertion simulation (e.g. adding 50 products)
    if (!category) {
      return res.status(400).json({ error: 'Category is required for batch insertion simulation.' });
    }

    const batch = [];
    const baseTime = Date.now();
    for (let i = 0; i < insertCount; i++) {
      const idx = Math.floor(Math.random() * 1000000);
      batch.push({
        name: `Simulated Product #${idx}`,
        category,
        price: parseFloat((Math.random() * 500 + 5).toFixed(2)),
        created_at: new Date(baseTime + i * 10), // slightly offset by 10ms to avoid overlap
        updated_at: new Date(baseTime + i * 10)
      });
    }

    const result = await productsCollection.insertMany(batch);
    res.status(201).json({
      message: `Successfully inserted ${insertCount} products.`,
      inserted_count: result.insertedCount
    });

  } catch (error) {
    console.error('Error creating product:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// Start the server
async function startServer() {
  try {
    // Establish database connection on startup
    await connectDb();
    
    app.listen(PORT, () => {
      console.log(`==================================================`);
      console.log(`  Server is running on http://localhost:${PORT}`);
      console.log(`  Environment: ${process.env.NODE_ENV || 'development'}`);
      console.log(`==================================================`);
    });
  } catch (error) {
    console.error('Server failed to start due to database connection error:', error);
    process.exit(1);
  }
}

startServer();
