export const TOPICS = [
  'CPA Marketing',
  'Affiliate Marketing',
  'Digital Marketing',
  'Meta Ads',
  'WordPress',
  'SEO + GEO + AEO',
  'Freelancing',
  'CPA / Affiliate',
  'AI Automation',
  'SEO',
]

export const CPA_CURRICULUM = [
  { title: 'Introduction to CPA Marketing and AI', lessonTitles: ['How CPA marketing works', 'The CPA conversion journey', 'Practical uses of AI'] },
  { title: 'CPA Networks and Offer Research', lessonTitles: ['Understanding CPA networks', 'Evaluating offers and terms', 'Choosing a suitable offer'] },
  { title: 'Landing Pages and Marketing Funnels', lessonTitles: ['Landing page essentials', 'Planning a simple funnel', 'Calls to action and conversion basics'] },
  { title: 'WordPress and AI Blogging', lessonTitles: ['WordPress publishing basics', 'Planning useful blog content', 'AI-assisted drafting and editing'] },
  { title: 'Free Website Platforms', lessonTitles: ['Comparing free publishing platforms', 'Building a simple web presence', 'Platform limitations and next steps'] },
  { title: 'SEO, GEO and AEO', lessonTitles: ['Search engine optimization basics', 'Content for generative search', 'Answer engine optimization fundamentals'] },
  { title: 'Video Marketing and Traffic', lessonTitles: ['Planning short-form video', 'Creating a useful video outline', 'Organic video distribution'] },
  { title: 'Q&A and Forum Traffic', lessonTitles: ['Finding relevant communities', 'Writing helpful answers', 'Community guidelines and trust'] },
  { title: 'Paid Traffic and AI Advertising', lessonTitles: ['Paid traffic fundamentals', 'Ad creative and audience research', 'Responsible AI-assisted ad workflows'] },
  { title: 'Campaign Scaling and Tracking', lessonTitles: ['Tracking campaign performance', 'Reading basic campaign metrics', 'Scaling and optimization checkpoints'] },
].map((module, sortOrder) => ({ ...module, sortOrder }))

export const SAMPLE_COURSES = [
  { id: 'preview-1', slug: 'cpa-marketing-with-ai', topic: 'CPA Marketing', title: 'CPA Marketing with AI', subtitle: 'Explore CPA campaign fundamentals and practical AI-assisted workflows.', level: 'Beginner', duration: 'Self-paced', lessons: 0, price: 3000, currency: 'bdt', accent: 'indigo', featured: true, format: 'Live + recorded', modules: CPA_CURRICULUM, isSample: true },
  { id: 'preview-2', slug: 'affiliate-marketing-with-ai', topic: 'Affiliate Marketing', title: 'Affiliate Marketing with AI', subtitle: 'Learn how to plan affiliate content and use AI to work more efficiently.', level: 'Beginner', duration: 'Self-paced', lessons: 0, price: 5000, currency: 'bdt', accent: 'violet', format: 'Live + recorded', isSample: true },
  { id: 'preview-3', slug: 'digital-marketing', topic: 'Digital Marketing', title: 'Digital Marketing', subtitle: 'Build practical skills across digital channels, content and campaigns.', level: 'All levels', duration: 'Self-paced', lessons: 0, price: 8000, currency: 'bdt', accent: 'blue', format: 'Live + recorded', isSample: true },
  { id: 'preview-4', slug: 'meta-ads-full-course', topic: 'Meta Ads', title: 'Meta Ads Full Course', subtitle: 'Learn to plan, launch and improve Meta advertising campaigns.', level: 'Beginner', duration: 'Self-paced', lessons: 0, price: 5000, currency: 'bdt', accent: 'pink', format: 'Live + recorded', isSample: true },
  { id: 'preview-5', slug: 'wordpress-full-setup', topic: 'WordPress', title: 'WordPress Full Setup', subtitle: 'Set up a WordPress website and learn the essentials of managing it.', level: 'Beginner', duration: 'Self-paced', lessons: 0, price: 2000, currency: 'bdt', accent: 'navy', format: 'Live + recorded', isSample: true },
  { id: 'preview-6', slug: 'seo-geo-aeo', topic: 'SEO + GEO + AEO', title: 'SEO + GEO + AEO', subtitle: 'Understand search optimization for traditional and AI-powered discovery.', level: 'Beginner', duration: 'Self-paced', lessons: 0, price: 2000, currency: 'bdt', accent: 'green', format: 'Live + recorded', isSample: true },
]
