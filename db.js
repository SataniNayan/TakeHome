import { MongoClient } from 'mongodb';
import dotenv from 'dotenv';

dotenv.config();

const DEFAULT_URI = 'mongodb://localhost:27017/codevector-products';
const uri = process.env.MONGODB_URI || process.env.DATABASE_URL || DEFAULT_URI;

let client = null;
let db = null;

export async function connectDb() {
  if (db) return db;

  try {
    client = new MongoClient(uri, {
      maxPoolSize: 10, // Maintain up to 10 socket connections
      minPoolSize: 2,  // Keep at least 2 connections open
    });
    
    await client.connect();
    // Extract database name from URI, default to 'codevector-products' if not present
    const urlParts = uri.split('/');
    const dbName = urlParts[urlParts.length - 1]?.split('?')[0] || 'codevector-products';
    db = client.db(dbName);
    
    console.log(`Successfully connected to MongoDB database: ${dbName}`);
    
    // Ensure indexes are created
    await ensureIndexes();
    
    return db;
  } catch (error) {
    console.error('Failed to connect to MongoDB:', error);
    throw error;
  }
}

export function getDb() {
  if (!db) {
    throw new Error('Database not initialized. Call connectDb() first.');
  }
  return db;
}

export async function closeDb() {
  if (client) {
    await client.close();
    client = null;
    db = null;
    console.log('MongoDB connection closed.');
  }
}

async function ensureIndexes() {
  if (!db) return;
  
  const productsCollection = db.collection('products');
  
  try {
    console.log('Initializing database indexes...');
    
    // 1. Index for pagination without category filter (sorting newest first: created_at DESC, _id DESC)
    const index1Name = await productsCollection.createIndex(
      { created_at: -1, _id: -1 },
      { name: 'idx_created_at_desc_id_desc' }
    );
    console.log(`Created index: ${index1Name}`);
    
    // 2. Index for pagination with category filter (category ASC, created_at DESC, _id DESC)
    const index2Name = await productsCollection.createIndex(
      { category: 1, created_at: -1, _id: -1 },
      { name: 'idx_category_asc_created_at_desc_id_desc' }
    );
    console.log(`Created index: ${index2Name}`);
    
  } catch (error) {
    console.error('Error creating database indexes:', error);
    throw error;
  }
}
