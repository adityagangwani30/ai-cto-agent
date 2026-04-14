import express, { Request, Response } from 'express';
import path from 'path';
import dotenv from 'dotenv';
import { createWebhookHandler } from './webhook';

// Load shared repo secrets first, then service-local overrides.
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config();

const app = express();
const PORT = process.env.GITHUB_INTEGRATION_PORT || process.env.PORT || 4004;

if (!process.env.GITHUB_TOKEN) {
  console.warn('⚠️  GITHUB_TOKEN is not set - PR comments will fail!');
}

console.log(`🔧 Server config:`);
console.log(`   Port: ${PORT}`);
console.log(`   GitHub Token: ${process.env.GITHUB_TOKEN ? '✓ set' : '✗ MISSING'}`);
console.log(`   Webhook Secret: ${process.env.GITHUB_WEBHOOK_SECRET ? '✓ set' : '✗ not configured (optional)'}`);
console.log(`   NVIDIA API Key: ${process.env.NVIDIA_API_KEY ? '✓ set' : '✗ not configured (optional)'}`);

// Raw body buffer for webhook signature verification
app.use('/webhook', express.json({
  verify: (req: any, _res, buf) => {
    req.rawBody = buf;
  }
}));

// Webhook endpoint
app.post('/webhook', createWebhookHandler());

// Health check endpoint
app.get('/health', (_req: Request, res: Response) => {
  res.status(200).send('OK');
});

// Start server
app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
