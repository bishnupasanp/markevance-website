import type { FaqItem } from '../lib/structured-data.ts';

// Buyer-question H2s, literal two-sentence answers, a who-does-what table and
// visible FAQs (mirrored in FAQPage JSON-LD) for each industry page. Built
// only from approved scope; no prices, volumes, response times or guarantees.
export interface IndustryQuestion {
  readonly question: string;
  readonly answer: string;
}

export interface IndustryAnswers {
  readonly journey: IndustryQuestion;
  readonly problem: IndustryQuestion;
  readonly work: IndustryQuestion;
  readonly scope: IndustryQuestion;
  readonly scopeTeam: string;
  readonly scopeRows: readonly {
    task: string;
    markevance: string;
    client: string;
  }[];
  readonly faqHeading: string;
  readonly faqs: readonly FaqItem[];
}

export const industryAnswers: Readonly<Record<string, IndustryAnswers>> = {
  '/industries/technology-software/': {
    journey: {
      question:
        'How does a B2B software buyer move from first contact to a sales opportunity?',
      answer:
        'A buyer moves from a target account that fits your customer profile, to a qualified conversation with a stated problem, to a meeting or demo led by your team. It becomes an opportunity only when your team confirms a credible commercial next step.',
    },
    problem: {
      question: 'What does a technology buyer need before agreeing to a demo?',
      answer:
        'A technology buyer needs a clear explanation of the problem your product solves, who it serves and why a conversation is worth their time. Markevance builds that context into search pages, campaigns and outreach before asking for a meeting.',
    },
    work: {
      question:
        'What does Markevance do for technology and software companies?',
      answer:
        'Markevance clarifies account and buyer fit, connects inbound search and paid campaigns with outbound prospect research, and qualifies interest into booked meetings. Meeting feedback and opportunity outcomes are then used to improve targeting, messages and qualification.',
    },
    scope: {
      question:
        'What does Markevance handle, and what stays with your sales team?',
      answer:
        'Markevance handles targeting, prospect research, outreach, qualification, follow-up and meeting booking. Your sales team runs technical demos, detailed pricing, negotiation and the close.',
    },
    scopeTeam: 'Your sales team',
    scopeRows: [
      {
        task: 'Customer profile and target accounts',
        markevance: 'Researches and drafts',
        client: 'Approves',
      },
      {
        task: 'Inbound campaigns and outbound outreach',
        markevance: 'Plans and runs',
        client: 'Reviews messaging and product claims',
      },
      {
        task: 'Qualification',
        markevance: 'Checks against agreed criteria',
        client: 'Agrees the criteria',
      },
      {
        task: 'Meeting booking and brief',
        markevance: 'Books and briefs',
        client: 'Attends',
      },
      {
        task: 'Technical demo, pricing and close',
        markevance: 'Not included',
        client: 'Owns',
      },
    ],
    faqHeading: 'Common questions about technology and software marketing',
    faqs: [
      {
        question: 'Which technology businesses is this suited to?',
        answer:
          'SaaS, ERP, accounting, POS and inventory software providers, cybersecurity, cloud and IT services firms, and software development companies that sell to other businesses. It suits teams with a working product, existing customers and someone available to run sales conversations.',
      },
      {
        question:
          'Should a software company use free trials or sales-led demos?',
        answer:
          'It depends on who signs the contract, how complex the product is and how much help a buyer needs before committing. Many business software products use a hybrid: marketing creates interest, and sales development turns the right accounts into conversations.',
      },
      {
        question:
          'How do you choose between inbound and outbound for a software product?',
        answer:
          'We look at how buyers search for the problem, how clearly the target accounts can be defined and how long the sales cycle is. Search and paid campaigns suit active demand, account research and outreach suit a defined list of companies, and many B2B products need both.',
      },
      {
        question: 'Will Markevance run product demos for us?',
        answer:
          'No. Markevance qualifies interest, documents requirements and books the meeting with a brief. Your team runs technical demos, detailed pricing, negotiation and closing unless a broader scope is separately agreed.',
      },
      {
        question: 'Can you guarantee demos or new customers?',
        answer:
          'No. Meetings and revenue depend on your product, market, pricing and sales follow-up. We report qualified conversations, meetings attended and sales-accepted handoffs, and count opportunities only when your team confirms them.',
      },
    ],
  },
  '/industries/education/': {
    journey: {
      question: 'How does a student enquiry become an admission?',
      answer:
        'A prospective student moves from awareness of a programme to an enquiry, a qualification check and a counselling conversation. The student then applies, and the institution confirms the admission outcome.',
    },
    problem: {
      question: 'Why do student enquiries fail to reach counselling?',
      answer:
        'Enquiries stall when promotion attracts interest without programme fit, or when admissions teams cannot see each enquiry’s source, requirements and follow-up status. Markevance aligns programme information, targeting and qualification with the counselling process so each enquiry has a clear next step.',
    },
    work: {
      question: 'What does Markevance do for colleges and education providers?',
      answer:
        'Markevance plans campaigns around priority programmes, connects search, ads and landing pages to accurate programme details, and supports enquiry qualification and counselling booking. Progression from enquiry to confirmed admission is tracked using the institution’s own records.',
    },
    scope: {
      question:
        'What does Markevance handle, and what stays with your admissions team?',
      answer:
        'Markevance supports demand generation, enquiry capture, qualification, follow-up systems and counselling booking. Your admissions team owns programme accuracy, eligibility decisions, counselling, applications and final admissions.',
    },
    scopeTeam: 'Your admissions team',
    scopeRows: [
      {
        task: 'Priority programmes and student profiles',
        markevance: 'Drafts with you',
        client: 'Confirms capacity and deadlines',
      },
      {
        task: 'Search, campaigns and landing pages',
        markevance: 'Plans and runs',
        client: 'Approves programme details',
      },
      {
        task: 'Enquiry qualification and routing',
        markevance: 'Checks against agreed criteria',
        client: 'Agrees the criteria',
      },
      {
        task: 'Counselling booking',
        markevance: 'Books within the agreed scope',
        client: 'Counsels the student',
      },
      {
        task: 'Eligibility, applications and admission',
        markevance: 'Not included',
        client: 'Owns',
      },
    ],
    faqHeading: 'Common questions about education marketing',
    faqs: [
      {
        question: 'Which education providers do you work with?',
        answer:
          'Private colleges, IT institutes, training institutes, professional certification providers, education consultancies and EdTech businesses with a defined programme. The work suits institutions with staff available to counsel students and follow up enquiries.',
      },
      {
        question: 'What should an education CRM track?',
        answer:
          'At minimum, each enquiry’s source, programme of interest, assigned counsellor, current stage and next follow-up date. With those fields recorded, an institution can see where enquiries stall between first contact, counselling, application and admission.',
      },
      {
        question: 'Who checks programme details such as fees and eligibility?',
        answer:
          'The institution does. Markevance uses only programme information the institution has confirmed, and fees, eligibility, accreditation, deadlines and admission claims are checked before anything is published.',
      },
      {
        question: 'Do you handle student counselling or admission decisions?',
        answer:
          'No. Markevance supports demand generation, enquiry capture, qualification, follow-up systems and counselling booking. The institution owns counselling, eligibility decisions, application requirements and final admissions.',
      },
      {
        question: 'Can you guarantee admissions or enrolment numbers?',
        answer:
          'No. Admissions depend on programme fit, fees, eligibility, counselling and each student’s own decision. We report enquiries, qualified enquiries, counselling attended and applications, and count admissions only as confirmed by the institution’s records.',
      },
    ],
  },
};
