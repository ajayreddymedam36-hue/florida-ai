import { Router } from 'express';
import { geocodeLocation } from '../config/maps.js';
import { getPlatformStats } from '../services/userService.js';

const router = Router();

/**
 * GET /api/platform/stats
 * Returns genuine Firestore document counts (no fake numbers).
 */
router.get('/stats', async (_req, res, next) => {
  try {
    const result = await getPlatformStats();
    res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/platform/geocode?address=...
 * Server-side location geocoding via Google Maps Geocoding API when configured.
 */
router.get('/geocode', async (req, res, next) => {
  try {
    const result = await geocodeLocation(req.query.address || '');
    res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error) {
    next(error);
  }
});

export default router;
