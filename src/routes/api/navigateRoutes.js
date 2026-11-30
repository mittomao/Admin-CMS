const express = require('express');
const router = express.Router();
const navigateController = require('../../controllers/admin/navigateController');
const { requireAuth } = require('../../middlewares/authMiddleware');
const csrfMiddleware = require('../../middlewares/csrfMiddleware');

router.use(requireAuth);

// Navigate context & metadata endpoints
router.get('/navigate/context', navigateController.getContext);
router.get('/navigate/search-meta', navigateController.getSearchMeta);

// Subitems & Links endpoints
router.get('/items/:id/subitems', navigateController.getSubitems);
router.get('/items/:id/links', navigateController.getItemLinks);

// Structured Search endpoint
router.get('/search', navigateController.advancedSearch);

// User recent items endpoints
router.get('/me/recent', navigateController.getRecentItems);
router.post('/me/recent', csrfMiddleware.verifyToken, navigateController.recordRecentItem);

// User favorites endpoints
router.get('/me/favorites', navigateController.getFavorites);
router.post('/me/favorites', csrfMiddleware.verifyToken, navigateController.addFavorite);
router.delete('/me/favorites/:itemId', csrfMiddleware.verifyToken, navigateController.removeFavorite);
router.put('/me/favorites/order', csrfMiddleware.verifyToken, navigateController.reorderFavorites);

module.exports = router;
