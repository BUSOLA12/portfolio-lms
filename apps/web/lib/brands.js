// The two brands this one web app serves, as page metadata.
//
// Greenate Tech is the company and its marketing site, the client side (D23).
// Greenate Learning is the LMS: everything a learner, guardian or admin uses
// (D24). The root layout carries Greenate Tech; the (auth), (app) and (admin)
// layouts each spread learningMetadata over it, so a tab and a home-screen
// shortcut always name the product the person is actually in.

export const techMetadata = {
  title: {
    default: 'Greenate Tech',
    template: '%s · Greenate Tech',
  },
  icons: {
    icon: [{ url: '/brand/tech-icon.svg', type: 'image/svg+xml' }],
    apple: [{ url: '/brand/tech-apple-icon.png', sizes: '180x180' }],
  },
};

// `absolute`, not `default`: a section's own title would otherwise pass through
// the root's Greenate Tech template and read "Greenate Learning · Greenate Tech".
export const learningMetadata = {
  title: {
    absolute: 'Greenate Learning',
    template: '%s · Greenate Learning',
  },
  icons: {
    icon: [{ url: '/brand/learning-icon.svg', type: 'image/svg+xml' }],
    apple: [{ url: '/brand/learning-apple-icon.png', sizes: '180x180' }],
  },
};
