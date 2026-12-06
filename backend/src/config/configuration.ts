export default () => ({
  port: parseInt(process.env.PORT || '3000', 10),
  database: { url: process.env.DATABASE_URL },
  jwt: {
    secret: process.env.JWT_SECRET || 'change-me-in-production',
    accessExpiry: process.env.JWT_ACCESS_EXPIRY || '365d',
    refreshExpiry: process.env.JWT_REFRESH_EXPIRY || '365d',
  },
  redis: {
    host: process.env.REDIS_HOST,
    port: parseInt(process.env.REDIS_PORT || '6379', 10),
  },
  cors: { origins: (process.env.CORS_ORIGINS || 'http://localhost:3001').split(',') },
  setupKey: process.env.SETUP_KEY || 'setup-change-me',
});
