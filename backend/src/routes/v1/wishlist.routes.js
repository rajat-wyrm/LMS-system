const express = require('express');
const router = express.Router();
const { prisma } = require('../../config/db');
const { protect } = require('../../middlewares/auth.middleware');

const isValidId = (id) => typeof id === 'string' && id.trim().length > 0;

// GET: Fetch all wishlisted courses for the logged-in user
router.get('/', protect, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: { wishlistedCourses: true }
    });
    res.json({ success: true, data: user ? user.wishlistedCourses : [] });
  } catch (error) {
    next(error);
  }
});

// POST: Add a specific course to the user's wishlist
router.post('/', protect, async (req, res, next) => {
  try {
    const { courseId } = req.body || {};
    if (!isValidId(courseId)) {
      return res.status(400).json({ success: false, message: 'courseId is required' });
    }
    const course = await prisma.course.findUnique({
      where: { id: courseId },
      select: { id: true }
    });
    if (!course) {
      return res.status(404).json({ success: false, message: 'Course not found' });
    }
    await prisma.user.update({
      where: { id: req.user.id },
      data: { wishlistedCourses: { connect: { id: courseId } } }
    });
    res.json({ success: true, message: 'Added to wishlist' });
  } catch (error) {
    next(error);
  }
});

// DELETE: Remove a specific course from the user's wishlist
router.delete('/:courseId', protect, async (req, res, next) => {
  try {
    const { courseId } = req.params;
    if (!isValidId(courseId)) {
      return res.status(400).json({ success: false, message: 'courseId is required' });
    }
    await prisma.user.update({
      where: { id: req.user.id },
      data: { wishlistedCourses: { disconnect: { id: courseId } } }
    });
    res.json({ success: true, message: 'Removed from wishlist' });
  } catch (error) {
    next(error);
  }
});

module.exports = router;