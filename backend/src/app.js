import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import env from './config/env.js';
import routes from './routes/index.js';
import notFound from './middleware/notFound.js';
import errorHandler from './middleware/errorHandler.js';
import { apiLimiter } from './middleware/rateLimiter.js';
import ApiError from './utils/ApiError.js';

const app = express();

// Needed for correct client IPs (rate limiting, security logs) behind a proxy / load balancer.
app.set('trust proxy', env.trustProxy);

// Security headers
app.use(helmet());

// CORS for the React frontend (credentials: true lets the browser send the HTTP-only auth cookie)
app.use(
  cors({
    origin: (origin, callback) => {
      // Allow non-browser clients (curl, Postman) which send no Origin header
      if (!origin || env.clientUrls.includes(origin)) {
        return callback(null, true);
      }
      return callback(new ApiError(403, `CORS blocked for origin: ${origin}`, null, 'CORS_BLOCKED'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    exposedHeaders: ['RateLimit', 'RateLimit-Policy', 'Retry-After'], // lets the frontend read rate-limit info
    maxAge: 600, // browsers may cache the preflight answer for 10 minutes
    optionsSuccessStatus: 204,
  })
);

// Body and cookie parsing
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: true, limit: '10kb' }));
app.use(cookieParser());

// API routes (with a general rate limit; stricter limits are applied per auth route)
app.use('/api', apiLimiter, routes);

// 404 + centralized error handling (must be last)
app.use(notFound);
app.use(errorHandler);

export default app;
