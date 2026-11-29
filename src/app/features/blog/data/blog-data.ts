import { BlogPost } from '../../../core/models/blog.model';

/**
 * Local development preview articles.
 * Used ONLY when `allowDevMockFallback` is true and Google Apps Script URL
 * is not yet configured. Never displayed as live Google Sheets content.
 */
export const BLOG_POSTS: BlogPost[] = [
  {
    id: '5-marketing-ideas',
    slug: '5-marketing-ideas',
    category: 'Marketing',
    color: 'orange',
    icon: 'target',
    title: '5 Practical Marketing Ideas for Growing Businesses',
    excerpt: 'Simple ways to make your marketing clearer, more consistent, and more useful to customers.',
    content: '',
    imageUrl: '',
    imageAlt: '5 Practical Marketing Ideas for Growing Businesses',
    author: 'Growth Marketing Team',
    publishedAt: '2026-10-15',
    status: 'Published',
    featured: true,
    seoDescription: 'Simple ways to make your marketing clearer, more consistent, and more useful to customers.',
    sections: [
      {
        heading: 'Know exactly who you want to reach',
        paragraph: 'Start with a clear picture of your ideal customer. What problem do they want solved, and what questions do they ask before buying?'
      },
      {
        heading: 'Keep the message consistent',
        paragraph: 'Use a recognisable visual style and a clear offer across your website, social pages, and campaigns. Repetition builds familiarity.'
      },
      {
        heading: 'Show your work',
        paragraph: 'Share useful examples, behind-the-scenes moments, services, and answers to real customer questions.'
      },
      {
        heading: 'Make the next step obvious',
        paragraph: 'Every piece of content should make it easy for a visitor to contact you, ask a question, or explore a service.'
      },
      {
        heading: 'Review and improve',
        paragraph: 'Track meaningful enquiries, conversations, and outcomes rather than only likes or views. Small improvements add up.'
      }
    ]
  },
  {
    id: 'meta-ads-basics',
    slug: 'meta-ads-basics',
    category: 'Marketing',
    color: 'teal',
    icon: 'chart',
    title: 'Before You Run Meta Ads: Start With These Basics',
    excerpt: 'A clear offer, the right audience, and strong creative can make an important difference.',
    content: '',
    imageUrl: '',
    imageAlt: 'Before You Run Meta Ads: Start With These Basics',
    author: 'Growth Marketing Team',
    publishedAt: '2026-10-20',
    status: 'Published',
    featured: true,
    seoDescription: 'A clear offer, the right audience, and strong creative can make an important difference.',
    sections: [
      {
        heading: 'Get clear on your objective',
        paragraph: 'Decide whether the main goal is awareness, conversations, website visits, or leads. Build your campaign around that objective.'
      },
      {
        heading: 'Create an offer people understand',
        paragraph: 'Keep the message simple: who it is for, why it matters, and what someone should do next.'
      },
      {
        heading: 'Match the creative to the audience',
        paragraph: 'Use visuals and words that make the product or service easy to recognise. Test thoughtful variations.'
      },
      {
        heading: 'Check the full customer journey',
        paragraph: 'If your ad invites someone to enquire, make sure they can reach you easily and receive a timely response.'
      }
    ]
  },
  {
    id: 'reels-storytelling',
    slug: 'reels-storytelling',
    category: 'Creative',
    color: 'gold',
    icon: 'film',
    title: 'The Power of Short-Form Video for Your Brand',
    excerpt: 'Why a clear story often matters more than complicated editing.',
    content: '',
    imageUrl: '',
    imageAlt: 'The Power of Short-Form Video for Your Brand',
    author: 'Growth Marketing Team',
    publishedAt: '2026-10-25',
    status: 'Published',
    featured: true,
    seoDescription: 'Why a clear story often matters more than complicated editing.',
    sections: [
      {
        heading: 'Open with a reason to watch',
        paragraph: 'Your first seconds should answer a viewer’s question or introduce something genuinely interesting.'
      },
      {
        heading: 'Focus on one idea',
        paragraph: 'A short reel works best when the message is specific and easy to understand.'
      },
      {
        heading: 'Use authentic moments',
        paragraph: 'Product demonstrations, common questions, process clips, and customer education can all make engaging videos.'
      },
      {
        heading: 'Invite the next action',
        paragraph: 'Close with a simple next step, such as following for more tips or contacting your business.'
      }
    ]
  },
  {
    id: 'social-calendar',
    slug: 'social-calendar',
    category: 'Social Media',
    color: 'navy',
    icon: 'calendar',
    title: 'How to Build a Social Media Content Calendar',
    excerpt: 'An uncomplicated method for planning your posts and keeping your message consistent.',
    content: '',
    imageUrl: '',
    imageAlt: 'How to Build a Social Media Content Calendar',
    author: 'Growth Marketing Team',
    publishedAt: '2026-11-01',
    status: 'Published',
    featured: false,
    seoDescription: 'An uncomplicated method for planning your posts and keeping your message consistent.',
    sections: [
      {
        heading: 'Choose your content themes',
        paragraph: 'Pick a few recurring themes, such as education, product highlights, team stories, and FAQs.'
      },
      {
        heading: 'Set a realistic schedule',
        paragraph: 'Publish as frequently as your team can maintain quality. Consistency matters more than volume.'
      },
      {
        heading: 'Prepare reusable formats',
        paragraph: 'Create simple templates for tips, explainers, announcements, and short videos.'
      },
      {
        heading: 'Leave room for timely content',
        paragraph: 'A content calendar should guide your work without making it inflexible.'
      }
    ]
  },
  {
    id: 'better-ad-creative',
    slug: 'better-ad-creative',
    category: 'Creative',
    color: 'coral',
    icon: 'design',
    title: 'What Makes a Strong Digital Ad Creative?',
    excerpt: 'Design principles that help your message stand out without becoming cluttered.',
    content: '',
    imageUrl: '',
    imageAlt: 'What Makes a Strong Digital Ad Creative?',
    author: 'Growth Marketing Team',
    publishedAt: '2026-11-08',
    status: 'Published',
    featured: false,
    seoDescription: 'Design principles that help your message stand out without becoming cluttered.',
    sections: [
      {
        heading: 'Lead with one message',
        paragraph: 'Choose the most important thing someone should understand and make it visually prominent.'
      },
      {
        heading: 'Create clear contrast',
        paragraph: 'Readable text, sensible spacing, and an obvious focal point make the creative easier to scan.'
      },
      {
        heading: 'Build visual consistency',
        paragraph: 'Use your brand colours, typography, and a repeatable design system.'
      },
      {
        heading: 'Test the small details',
        paragraph: 'Try different headlines, visual crops, and calls to action, then compare useful outcomes.'
      }
    ]
  },
  {
    id: 'local-brand-growth',
    slug: 'local-brand-growth',
    category: 'Social Media',
    color: 'mint',
    icon: 'users',
    title: 'Small Ways Local Brands Can Build More Trust',
    excerpt: 'Useful customer-focused content ideas that help a business feel familiar and approachable.',
    content: '',
    imageUrl: '',
    imageAlt: 'Small Ways Local Brands Can Build More Trust',
    author: 'Growth Marketing Team',
    publishedAt: '2026-11-15',
    status: 'Published',
    featured: false,
    seoDescription: 'Useful customer-focused content ideas that help a business feel familiar and approachable.',
    sections: [
      {
        heading: 'Answer practical questions',
        paragraph: 'Share prices or processes when appropriate, explain what to expect, and respond to common concerns.'
      },
      {
        heading: 'Show the human side',
        paragraph: 'Introduce your team, your workspace, and the care that goes into your services.'
      },
      {
        heading: 'Make information easy to find',
        paragraph: 'Keep your address, hours, services, and contact channels clear and up to date.'
      },
      {
        heading: 'Communicate consistently',
        paragraph: 'Regular, useful updates make it easier for people to remember your business.'
      }
    ]
  }
];
