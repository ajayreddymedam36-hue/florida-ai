import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env.js';
import { initSupabase } from './config/supabase.js';
import { apiRateLimiter } from './middleware/rateLimiter.js';
import { notFoundHandler, errorHandler } from './middleware/errorHandler.js';
import apiRoutes from './routes/index.js';

// Initialize Supabase Admin safely if credentials are available
initSupabase();

const app = express();
app.set('trust proxy', 1);

// Security & HTTP middleware
app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      // Allow requests with no origin (e.g., server-to-server, curl, tests) or configured origins
      if (!origin || env.corsOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`Origin ${origin} not allowed by CORS`));
    },
    credentials: true,
  })
);

if (env.nodeEnv !== 'test') {
  app.use(morgan('dev'));
}

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));
app.use('/api', apiRateLimiter);

// Root metadata route
app.get('/', (_req, res) => {
  res.json({
    name: 'Findora AI API',
    tagline: 'Lost Something? Let AI Help You Find It.',
    healthEndpoint: '/api/health',
  });
});

// Mount REST API routes
app.use('/api', apiRoutes);

// 404 & global error handlers
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
