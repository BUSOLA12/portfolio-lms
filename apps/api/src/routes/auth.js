// Auth routes.
//
// Registration, the guardian claim, the session pair, password reset, and
// "Continue with Google" (D25).
//
// Every route here is unauthenticated and most of them either check a
// credential or send an email, so the whole router carries a generous
// per-address limit and the sensitive routes carry a tighter targeted one on
// top. `/logout` and `/me` are deliberately left to the address layer alone:
// both are cheap, and throttling logout would leave someone unable to end a
// session they want ended.

import express from 'express';

import {
  claim,
  completeReset,
  login,
  logout,
  me,
  register,
  requestReset,
  verifyEmail,
  resendInvitation,
} from '../controllers/authController.js';
import {
  completeGoogleSignUp,
  googleCallback,
  pendingGoogleSignUp,
  startGoogleSignIn,
} from '../controllers/googleAuthController.js';
import { requireAuth } from '../middleware/requireAuth.js';
import {
  authAddressLimiter,
  claimLimiter,
  emailDispatchLimiter,
  loginLimiter,
  registrationLimiter,
} from '../middleware/rateLimit.js';

const router = express.Router();

router.use(authAddressLimiter);

router.post('/register', registrationLimiter, register);
router.post('/claim', claimLimiter, claim);
router.post('/verify', claimLimiter, verifyEmail);
router.post('/invitation/resend', emailDispatchLimiter, resendInvitation);

router.post('/login', loginLimiter, login);
router.post('/logout', logout);
router.get('/me', requireAuth, me);

router.post('/password-reset', emailDispatchLimiter, requestReset);
router.post('/password-reset/complete', claimLimiter, completeReset);

// Google sign-in. Both are browser navigations answered with redirects. The
// claim limiter's budget fits: each attempt is one start and one callback, and
// the callback makes two outbound calls to Google that a caller should not be
// able to drive without limit.
router.get('/google', claimLimiter, startGoogleSignIn);
router.get('/google/callback', claimLimiter, googleCallback);

// Finishing a Google sign-up (1.18). Reading it is cheap; completing it creates
// an account and may send an invitation, so it carries registration's limit.
router.get('/google/sign-up', pendingGoogleSignUp);
router.post('/google/sign-up', registrationLimiter, completeGoogleSignUp);

export default router;
