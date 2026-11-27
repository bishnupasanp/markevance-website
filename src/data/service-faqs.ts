import type { FaqItem } from '../lib/structured-data.ts';
import type { SitePath } from '../types/site.ts';

// Buyer questions for service pages. The first item of each list is the
// page's definitional H2 and answer; the rest render as the visible FAQ with
// matching FAQPage JSON-LD. No prices, volumes, response times or guarantees.
export const serviceQuestions: Readonly<Record<SitePath, readonly FaqItem[]>> =
  {
    '/services/b2b-lead-generation/': [
      {
        question: 'What is B2B lead generation?',
        answer:
          'B2B lead generation is the process of identifying businesses that fit your offer, creating interest among their decision makers and capturing enough context for your sales team to start a relevant conversation. Markevance combines inbound marketing and outbound prospecting into one connected process.',
      },
      {
        question: 'What counts as a qualified lead?',
        answer:
          'A qualified lead is a contact that meets criteria agreed with you before the work starts, such as company fit, decision-making role, a relevant problem and readiness to talk. We agree this definition first because it guides targeting, campaign messages, form questions and the sales handoff.',
      },
      {
        question: 'Do you generate leads through inbound or outbound channels?',
        answer:
          'Both, depending on your buyer and sales cycle. Inbound work can include search, paid campaigns, content and landing pages. Outbound work can include account research, email, LinkedIn and calling where appropriate. Channels are chosen for the buyer, not added by default.',
      },
      {
        question:
          'Who handles the sales conversation after a lead is qualified?',
        answer:
          'Your team does. Markevance prepares the handoff with the prospect’s fit, stated requirements and agreed next step. Technical demos, final pricing, negotiation and closing stay with your sales team unless a broader scope is separately agreed.',
      },
      {
        question: 'Can you guarantee a number of leads?',
        answer:
          'No. Lead volume and quality depend on your market, offer, channel investment and follow-up. We set measures with you, report qualified leads separately from raw enquiries and improve the system based on what the evidence shows.',
      },
    ],
    '/services/paid-acquisition/': [
      {
        question: 'What is paid acquisition?',
        answer:
          'Paid acquisition is the use of advertising platforms such as Google Ads, Meta and LinkedIn to reach buyers who are likely to need your offer, and to turn that attention into enquiries. Markevance connects each campaign to a relevant landing page and measures lead quality, not only clicks.',
      },
      {
        question: 'Which advertising platforms do you use?',
        answer:
          'We select platforms for the buyer and the economics of the offer. Google Ads suits active search demand, Meta suits broad audiences such as student recruitment, and LinkedIn suits defined B2B roles. Retargeting is added where the buying cycle is long.',
      },
      {
        question: 'Is advertising spend included in your fee?',
        answer:
          'No. Advertising spend is paid separately from agency fees, and budget boundaries are agreed before campaigns launch.',
      },
      {
        question: 'How do you measure whether ads are working?',
        answer:
          'We track the path from click to enquiry to qualified lead, using conversion tracking agreed with you. Reporting separates platform metrics such as impressions and clicks from the enquiries your team can actually use.',
      },
      {
        question:
          'Is boosting social media posts the same as paid acquisition?',
        answer:
          'No. Boosting increases the reach of a post. Paid acquisition plans campaigns around a buyer, an offer, a landing page and a conversion definition, so spend can be judged by the enquiries it produces.',
      },
    ],
    '/services/seo-aeo-geo/': [
      {
        question: 'What is the difference between SEO, AEO and GEO?',
        answer:
          'SEO (search engine optimization) improves how your pages are crawled, indexed and ranked in search results. AEO (answer engine optimization) makes your content easy to quote as a direct answer. GEO (generative engine optimization) helps AI assistants such as ChatGPT, Gemini and Perplexity understand and cite your business accurately. Markevance treats them as one connected discipline.',
      },
      {
        question: 'Do I need special schema or files for AI search?',
        answer:
          'Google states that its AI search features need no special markup beyond normal SEO best practice. Accurate structured data, crawlable pages and clear, well-sourced content still help every engine understand your business. We add only truthful markup that matches what is on the page.',
      },
      {
        question: 'How long does SEO take to show results?',
        answer:
          'It depends on your site’s technical condition, competition and how much useful content you can publish. Technical fixes can be made quickly, but rankings and AI citations build over months. We do not promise rankings or citations because search platforms control their results.',
      },
      {
        question: 'What does an SEO, AEO and GEO audit cover?',
        answer:
          'Crawl access, indexing, canonical URLs, site structure, mobile usability, performance constraints, structured data, internal links and how clearly each commercial page answers a buyer question. The audit ends with prioritized fixes and a content plan.',
      },
      {
        question: 'How do you measure search visibility?',
        answer:
          'We track indexing of important pages, relevant search queries, organic landing-page visits and enquiries from search. AI referrals are reported where analytics can observe them, kept separate from unverified claims about AI visibility.',
      },
    ],
    '/services/fractional-sdr/': [
      {
        question: 'What is a fractional SDR?',
        answer:
          'A fractional SDR (sales development representative) is shared, part-time sales-development capacity provided by an outside team. The SDR researches prospects, reaches out, qualifies interest, follows up and books meetings for your sales team, without you hiring a full-time role.',
      },
      {
        question: 'What does a fractional SDR do day to day?',
        answer:
          'Prospect research and list building, outreach by email, LinkedIn and calls where appropriate, qualification against agreed criteria, follow-up, CRM updates, meeting booking and pipeline reporting.',
      },
      {
        question: 'When does a fractional SDR make sense instead of hiring?',
        answer:
          'When a founder or small sales team is spending its time on prospecting and follow-up instead of selling, and the business is not yet ready to recruit, train and manage a full-time SDR.',
      },
      {
        question: 'Do you close deals for us?',
        answer:
          'No. Markevance books and hands off qualified meetings. Technical demos, final pricing, negotiation, contracts and closing remain with your team. Booked meetings, attended meetings and accepted opportunities are reported separately.',
      },
      {
        question: 'What do you need from us to start?',
        answer:
          'A clear offer, an agreed definition of a qualified prospect, product and pricing context for conversations, access to your CRM or a shared tracker, and a named person who will take the meetings.',
      },
    ],
    '/services/crm-automation/': [
      {
        question: 'What is CRM and marketing automation support?',
        answer:
          'It is the setup of the stages, ownership rules, follow-up tasks and reports that make sure every enquiry has an owner and a next action. Automation is used where it removes repetitive work without hiding important decisions.',
      },
      {
        question: 'Which CRM should we use?',
        answer:
          'The right CRM depends on your team size, sales process, budget and existing tools. We can recommend one or work within the CRM you already use. The process design matters more than the software.',
      },
      {
        question: 'What should a lead-management process include?',
        answer:
          'Defined lead stages, qualification criteria, an owner for each stage, response-time expectations, follow-up rules, source tracking and a report that separates enquiries, qualified leads, meetings and opportunities.',
      },
      {
        question: 'Can you connect our website forms to the CRM?',
        answer:
          'Yes, where the tools allow it. Form submissions can be routed to a CRM or shared sheet with their source, assigned to an owner and followed by a reminder, so enquiries are not lost in an inbox.',
      },
      {
        question: 'Do you run the CRM for us after setup?',
        answer:
          'Ongoing CRM administration is agreed per engagement. Your team can take over day-to-day use after setup and training, with Markevance reviewing pipeline reporting where that is part of the scope.',
      },
    ],
  };

// Literal two-sentence answers placed directly under each buyer-question H2.
export interface ServiceAnswers {
  include: string;
  process: string;
  measured: string;
  scope: string;
}

export const serviceAnswers: Record<string, ServiceAnswers> = {
  '/services/b2b-lead-generation/': {
    include:
      'B2B lead generation covers target-account definition, demand creation, enquiry capture and qualification, and a prepared handoff to your sales team. Each step is scoped around the buyers you can actually serve.',
    process:
      'We agree account and buyer fit, reach those buyers with a relevant problem and offer, then check fit, interest and readiness. Qualified leads reach your sales team with an actionable next step.',
    measured:
      'It is measured by enquiries by source, qualified-lead rate, accepted sales handoffs and meeting progression. Cost per qualified lead is reported where the data supports it.',
    scope:
      'Markevance handles research, demand, qualification and meeting booking. Your team owns technical demos, detailed pricing, negotiation and the close.',
  },
  '/services/paid-acquisition/': {
    include:
      'Paid acquisition covers channel and budget planning, matching ads to landing pages, conversion tracking and regular review. Advertising spend is kept separate from agency fees.',
    process:
      'We choose the offer, audience and budget, connect each ad to a relevant landing page, and review the enquiries that result. Changes are made only where the evidence supports them.',
    measured:
      'It is measured by spend, landing-page enquiries, cost per enquiry and the share of enquiries that qualify. Revenue or admissions are attributed only where your records support it.',
    scope:
      'Markevance plans, builds and reviews the campaigns. Your team approves budget, responds to enquiries and runs the sales or counselling conversation.',
  },
  '/services/seo-aeo-geo/': {
    include:
      'SEO, AEO and GEO work covers a technical audit, search-intent mapping, accurate answer-led content and ongoing measurement. It is built on what your team genuinely knows.',
    process:
      'We find access and content gaps, give each page a clear buyer purpose, then publish useful, accurate information. Discovery and business relevance are reviewed on a regular cycle.',
    measured:
      'It is measured by indexing of important pages, relevant search queries, organic landing-page visits and enquiries from search. AI referrals are reported where they can be observed.',
    scope:
      'Markevance audits, plans and drafts the content. Your team supplies subject knowledge and approves what is published; search platforms control the results.',
  },
  '/services/fractional-sdr/': {
    include:
      'Fractional SDR support covers prospect research, outreach, qualification, follow-up, CRM updates and meeting booking. It gives the work between first contact and a booked meeting a clear owner.',
    process:
      'We identify relevant accounts and people, start a specific conversation, and establish fit and the next action. Booked meetings come with a brief so your team walks in prepared.',
    measured:
      'It is measured by relevant conversations, qualification outcomes, meetings booked and attended, and handoffs your team accepts. Disqualification reasons are reported too.',
    scope:
      'Markevance handles research, outreach, qualification, follow-up and booking. Your team runs technical demos, detailed pricing, negotiation and the close.',
  },
  '/services/crm-automation/': {
    include:
      'CRM and automation work covers mapping the lead journey, configuring the CRM, automating specific follow-up tasks and making reports usable. Tool choice and costs are agreed before anything is built.',
    process:
      'We define stages and responsibilities, make that process visible in your tools, then test handoffs and failure cases. Records and ownership are kept current after launch.',
    measured:
      'It is measured by lead-source completeness, assigned ownership, follow-up completion and stage movement. Duplicate and missing records are tracked as well.',
    scope:
      'Markevance designs, configures and tests the system. Your team owns the CRM, the data and the day-to-day follow-up.',
  },
};

// One comparison table per service page: who does what.
export const serviceScopeRows: Record<
  string,
  readonly { task: string; markevance: string; client: string }[]
> = {
  '/services/b2b-lead-generation/': [
    {
      task: 'Ideal customer and account fit',
      markevance: 'Researches and drafts',
      client: 'Approves',
    },
    {
      task: 'Campaigns and outreach',
      markevance: 'Plans and runs',
      client: 'Reviews messaging',
    },
    {
      task: 'Lead qualification',
      markevance: 'Checks against agreed criteria',
      client: 'Agrees the criteria',
    },
    {
      task: 'Meeting booking and brief',
      markevance: 'Books and briefs',
      client: 'Attends',
    },
    {
      task: 'Demo, pricing and close',
      markevance: 'Not included',
      client: 'Owns',
    },
  ],
  '/services/paid-acquisition/': [
    {
      task: 'Channel and budget plan',
      markevance: 'Recommends',
      client: 'Approves and funds',
    },
    {
      task: 'Ads and landing pages',
      markevance: 'Builds and tests',
      client: 'Reviews claims',
    },
    {
      task: 'Conversion tracking',
      markevance: 'Sets up and checks',
      client: 'Owns the accounts',
    },
    {
      task: 'Responding to enquiries',
      markevance: 'Not included unless scoped',
      client: 'Owns',
    },
    {
      task: 'Revenue or admissions reporting',
      markevance: 'Reports where records allow',
      client: 'Shares outcomes',
    },
  ],
  '/services/seo-aeo-geo/': [
    {
      task: 'Technical audit and fixes',
      markevance: 'Audits and specifies',
      client: 'Grants site access',
    },
    {
      task: 'Search-intent and page map',
      markevance: 'Builds',
      client: 'Confirms priorities',
    },
    {
      task: 'Answer-led content',
      markevance: 'Drafts',
      client: 'Supplies expertise and approves',
    },
    {
      task: 'Structured data and llms.txt',
      markevance: 'Implements',
      client: 'Verifies facts',
    },
    {
      task: 'Rankings and AI citations',
      markevance: 'Not guaranteed',
      client: 'Not guaranteed',
    },
  ],
  '/services/fractional-sdr/': [
    {
      task: 'Prospect research and lists',
      markevance: 'Builds and validates',
      client: 'Approves fit criteria',
    },
    {
      task: 'Email, LinkedIn and calls',
      markevance: 'Runs',
      client: 'Approves messaging',
    },
    {
      task: 'Qualification and follow-up',
      markevance: 'Owns',
      client: 'Agrees the definition',
    },
    {
      task: 'Meeting booking and brief',
      markevance: 'Books and briefs',
      client: 'Attends',
    },
    {
      task: 'Demo, pricing and close',
      markevance: 'Not included',
      client: 'Owns',
    },
  ],
  '/services/crm-automation/': [
    { task: 'Lead journey and stages', markevance: 'Maps', client: 'Confirms' },
    {
      task: 'CRM configuration',
      markevance: 'Configures and tests',
      client: 'Owns the account',
    },
    {
      task: 'Automated follow-up tasks',
      markevance: 'Builds',
      client: 'Approves triggers',
    },
    {
      task: 'Daily follow-up',
      markevance: 'Not included unless scoped',
      client: 'Owns',
    },
    { task: 'Reporting', markevance: 'Sets up', client: 'Uses and acts on' },
  ],
};
