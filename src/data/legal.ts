import type { LegalDefinition } from '../types/public-pages.ts';

export const legalPages: readonly LegalDefinition[] = [
  {
    path: '/privacy-policy/',
    reviewPending: true,
    revisedOn: '2026-11-19',
    title: 'Privacy Policy',
    description:
      'What Markevance collects through its website, consultation form and client portal, who processes it, how long it is kept and how to make a privacy request.',
    intro:
      'You can explore Markevance without an account. This policy explains what happens to your information when you browse, contact us or use an invited client workspace.',
    sections: [
      {
        id: 'operator',
        title: 'Who handles your information',
        paragraphs: [
          'Bishnu Nakarmi operates Markevance in Nepal and is the contact for personal information handled through markevance.com. This policy covers the public website, enquiries made through it and the Markevance client portal. A client’s own website has its own privacy arrangements.',
        ],
        links: [
          {
            label: 'Email growwith@markevance.com',
            href: 'mailto:growwith@markevance.com',
          },
        ],
      },
      {
        id: 'browsing',
        title: 'When you browse',
        paragraphs: [
          'Your browser requests pages, images, scripts and fonts from the website. The hosting service may record your IP address, browser information, the page requested, the time and the server response in access or error logs. These records can help deliver the site, investigate faults and respond to misuse.',
          'The public site serves its fonts locally. Its application does not send browsing events to an analytics or advertising provider.',
        ],
      },
      {
        id: 'enquiries',
        title: 'When you contact us',
        paragraphs: [
          'The consultation form asks for your name, work email, company or institution, industry, growth challenge and objective. You can also share your website, phone number, team size and how you currently find customers. The form sends the consultation page path with the request.',
          'When you submit, Formspree receives these details, handles verification and sends a notification to the Markevance inbox hosted by Google. Formspree’s hosted spam check may use Google reCAPTCHA, which may process browser and connection information. Bishnu Nakarmi reads enquiries to assess fit, reply and discuss the work you requested.',
          'If you choose email or WhatsApp instead, we receive the contact details and messages you send through that channel. Please describe your business in general terms and leave out passwords, identity documents and personal records about students, customers or colleagues.',
        ],
        links: [
          {
            label: 'Formspree Privacy Policy',
            href: 'https://formspree.io/legal/privacy-policy/',
          },
          {
            label: 'Google Privacy Policy',
            href: 'https://policies.google.com/privacy',
          },
        ],
      },
      {
        id: 'client-portal',
        title: 'Client accounts and reporting',
        paragraphs: [
          'When an administrator invites you, the portal records your email address, the invitation and your assigned workspace. Supabase handles sign-in, password setup and recovery. Enter your password only on the portal. An administrator can manage your access using your account details.',
          'A workspace holds the business name, website address, work items and reporting snapshots. If reporting is connected, it can also hold Google Analytics or Search Console property identifiers, connection status and aggregated figures such as visits and search clicks. We use these records to deliver the engagement and show progress to authorised users.',
          'If your organisation gave us your work email or assigned you to a workspace, you can contact either your organisation or Markevance about that access. For questions about information you provided on a client’s own website, contact that business directly. The sample workspace uses fictional project and reporting data.',
        ],
      },
      {
        id: 'access',
        title: 'Who receives information and where',
        paragraphs: [
          'Bishnu Nakarmi handles consultation enquiries within Markevance. Our website host, Formspree, Google and Supabase process information for the functions described here. If you choose WhatsApp, its provider processes the conversation under its own terms.',
          'Authorised Markevance administrators manage client records. Invited users can view reports and work items for their assigned business and can download available reports. The Markevance Supabase project is hosted in Singapore. Using our providers can involve processing outside Nepal. A project’s hosting region does not establish where every provider processes support records, messages or backups.',
          'We may disclose relevant information where required by applicable law or a lawful order.',
        ],
        links: [
          {
            label: 'Supabase Privacy Policy',
            href: 'https://supabase.com/privacy',
          },
        ],
      },
      {
        id: 'retention',
        title: 'How long we keep records',
        paragraphs: [
          'If an enquiry does not become an engagement, we delete its submission record, notification emails and exported copies under our control six months after the last meaningful contact.',
          'If you become a client, we move relevant information into the client record and remove unnecessary duplicates. We retain workspace and service records while needed to deliver and administer the engagement. Contracts, invoices, tax records and records needed for a specific legal claim may need to be kept longer.',
          'Hosting logs and provider-managed backups have separate retention schedules. Removal from an active workspace or inbox may take effect before the corresponding backup expires.',
        ],
      },
      {
        id: 'choices',
        title: 'Ask about, correct or delete your information',
        paragraphs: [
          'Email Bishnu Nakarmi at growwith@markevance.com from the address you used, if possible. Say whether your request concerns an enquiry, a portal account or a particular workspace. You can ask what information we hold, request a copy or correction, ask for deletion, raise a concern, or withdraw permission for a use that depends on your consent.',
          'We may ask for enough information to verify your identity or your authority to act for a business. If we need to retain a record for a legal obligation or cannot fulfil part of your request, we will explain the reason. Please leave passwords and identity documents out of your initial message.',
        ],
        links: [
          {
            label: 'Email growwith@markevance.com',
            href: 'mailto:growwith@markevance.com',
          },
          {
            label: 'Nepal Law Commission · Privacy Act, 2075',
            href: 'https://lawcommission.gov.np/content/12261/the-privacy-act-2075/',
          },
        ],
      },
      {
        id: 'tracking',
        title: 'Browser storage and client analytics',
        paragraphs: [
          'Markevance remembers your chosen appearance on your device and uses tab storage for portal sign-in. Reporting supplied by a client’s connected Google property describes activity on that client’s website. Connecting a reporting source does not install a tracking tag on the public Markevance site.',
        ],
        links: [
          {
            label: 'Read the Cookie Policy',
            href: '/cookie-policy/',
          },
        ],
      },
      {
        id: 'newsletter',
        title: 'Newsletter and marketing',
        paragraphs: [
          'The site currently has no newsletter signup. Sending a consultation request does not subscribe you to a mailing list.',
        ],
      },
      {
        id: 'changes',
        title: 'Changes to this policy',
        paragraphs: [
          'We will revise this page when our providers or information practices change and show the revision date above. You can use the privacy contact listed here to ask about a change.',
        ],
      },
    ],
  },
  {
    path: '/terms/',
    reviewPending: true,
    revisedOn: '2026-11-19',
    title: 'Terms of Website Use',
    description:
      'Terms for browsing Markevance, requesting a consultation, using a client workspace and handling website materials and reports.',
    intro:
      'These terms cover markevance.com and its client portal. Paid services are governed by the written agreement for the engagement.',
    sections: [
      {
        id: 'purpose',
        title: 'Operator and scope',
        paragraphs: [
          'Bishnu Nakarmi operates Markevance in Nepal. You may use the public site to learn about our work and contact us about a business enquiry. If you act for an organisation, use its information and workspace only within the authority it has given you.',
          'A signed proposal or other written service agreement sets the scope, responsibilities, fees and delivery terms for client work. If these website terms and that agreement differ about the services, the agreement governs those services.',
        ],
      },
      {
        id: 'availability',
        title: 'Consultations and bookings',
        paragraphs: [
          'Give us accurate contact details and share only information you are entitled to provide. The form takes you to Formspree for verification. Its submission confirmation relates to the form. A meeting is booked when we separately agree the date and time with you.',
          'Submitting an enquiry creates no payment obligation. The public website has no checkout. Work begins under the arrangements agreed with the client.',
        ],
      },
      {
        id: 'portal-access',
        title: 'Accounts, invitations and client records',
        paragraphs: [
          'Use only your invitation and the workspace assigned to you. Keep your password and invitation or recovery links private. Sign out on a shared device and contact us promptly if you lose access, notice an unfamiliar workspace or believe someone else has used your account.',
          'Use client reports for your organisation’s authorised business purposes. Protect exported files and share them only with people entitled to receive them. Administrators should check the selected client before publishing data, assigning access or sending an invitation. Contact us when someone’s access should end.',
        ],
        links: [
          {
            label: 'Email growwith@markevance.com',
            href: 'mailto:growwith@markevance.com',
          },
        ],
      },
      {
        id: 'acceptable-use',
        title: 'Using the site responsibly',
        paragraphs: [
          'Use the site lawfully and respect other people’s privacy and intellectual property. Do not submit spam, upload harmful material, impersonate another person, disrupt the service, or try to view or change another client’s records without permission.',
          'We may restrict access where reasonably necessary to protect accounts, investigate misuse or comply with law. Contact us if you think your access was restricted in error.',
        ],
      },
      {
        id: 'materials',
        title: 'Website materials and your content',
        paragraphs: [
          'Markevance and its licensors retain their rights in the website’s original text, branding, illustrations and design. You may read, link to and share public pages for reference. Ask for permission before republishing the materials or using our branding in a way that suggests endorsement. Applicable third-party licences and rights granted by law continue to apply.',
          'You retain your rights in materials you provide. You authorise us to use them to respond to your request or perform the agreed services. Ownership and permitted uses of commissioned deliverables are set out in the client agreement.',
        ],
      },
      {
        id: 'outcomes',
        title: 'Examples, reports and results',
        paragraphs: [
          'Process diagrams and the sample workspace illustrate how an engagement can work. The sample figures are fictional. A live client report reflects the available source, reporting period and attribution method. Missing data, processing delays or a change in measurement can affect comparisons.',
          'Rankings, leads, meetings, admissions and revenue depend on the offer, market and follow-up. The website makes no guarantee of a particular business outcome.',
        ],
      },
      {
        id: 'responsibilities',
        title: 'Responsibilities during an engagement',
        paragraphs: [
          'For technology engagements, the client normally handles technical demos, pricing, negotiations and closing. Education providers remain responsible for programme accuracy, eligibility, counselling and admissions decisions. The written engagement records the responsibilities each party accepts.',
        ],
      },
      {
        id: 'references',
        title: 'External services and availability',
        paragraphs: [
          'Form verification, sign-in and external messaging depend on their respective providers. Their terms and privacy practices may apply when you use them. Maintenance, faults or provider outages can interrupt access. If you cannot use the form or portal, contact us by email.',
        ],
        links: [
          {
            label: 'Email growwith@markevance.com',
            href: 'mailto:growwith@markevance.com',
          },
          {
            label: 'Read the Privacy Policy',
            href: '/privacy-policy/',
          },
          {
            label: 'Read the Cookie Policy',
            href: '/cookie-policy/',
          },
        ],
      },
      {
        id: 'law-and-contact',
        title: 'Questions, disputes and updates',
        paragraphs: [
          'Please contact Bishnu Nakarmi at growwith@markevance.com about a website issue or dispute so we can try to resolve it. These website terms are governed by the laws of Nepal, subject to any mandatory protections that apply to you. Nothing here limits a right or remedy that the law does not allow the parties to exclude.',
          'We will post revisions on this page with the date shown above. A website update does not by itself amend a separately agreed client contract.',
        ],
        links: [
          {
            label: 'Email growwith@markevance.com',
            href: 'mailto:growwith@markevance.com',
          },
        ],
      },
    ],
  },
  {
    path: '/cookie-policy/',
    reviewPending: true,
    revisedOn: '2026-11-19',
    title: 'Cookie Policy',
    description:
      'The cookies and browser storage used by Markevance, including appearance preferences, portal sign-in, hosted form verification and your browser controls.',
    intro:
      'This policy explains what the Markevance site stores on your device, when a provider may set a cookie, and what clearing that data does.',
    sections: [
      {
        id: 'current-cookies',
        title: 'Cookies and similar storage',
        paragraphs: [
          'A cookie is a small value a website can ask your browser to send back with later requests. Local storage and session storage also hold values on your device. The website reads those values when needed.',
          'The Markevance application does not set first-party cookies for analytics, advertising or sign-in. The public pages load their fonts and images from the site. The appearance preference and portal sign-in use the browser storage described below.',
        ],
      },
      {
        id: 'appearance',
        title: 'Appearance preference',
        paragraphs: [
          'When you choose light or dark mode, the site saves that choice in local storage under markevance-color-mode. It contains the selected mode. It stays in that browser until you change the choice, clear site data or the browser removes it. Without a saved choice, the site follows your device’s colour setting.',
        ],
      },
      {
        id: 'portal-storage',
        title: 'Portal sign-in and password setup',
        paragraphs: [
          'The portal uses session storage under markevance-portal-session for the session information Supabase supplies after sign-in. This allows you to move between portal pages and refresh your session. Depending on the authentication flow, the library may also use related entries ending in -user or -code-verifier.',
          'An invitation or recovery link can set markevance-portal-password-setup to “pending” in session storage. This flag tells the portal to show password setup. The flag contains no password and is removed after successful setup or sign-out.',
          'These entries are scoped to the browser tab. They usually clear when its session ends, although browsers may restore a previous session. On shared devices, use Sign out in the portal. Markevance clears its portal sign-in and password-setup entries in that tab when you sign out.',
        ],
      },
      {
        id: 'third-parties',
        title: 'Form verification and external links',
        paragraphs: [
          'The consultation form sends your details to Formspree when you submit it. Markevance does not save the enquiry fields in local or session storage. Formspree may show Google reCAPTCHA on its hosted page. When reCAPTCHA runs, Google says it sets a necessary cookie named _GRECAPTCHA for risk analysis.',
          'Opening WhatsApp, Google or another external service from a link takes you to that provider. Its cookies and device storage follow its own policies. A hosting or security provider may also process requests or set a service cookie according to its live configuration.',
        ],
        links: [
          {
            label: 'Formspree Privacy Policy',
            href: 'https://formspree.io/legal/privacy-policy/',
          },
          {
            label: 'Google reCAPTCHA cookie information',
            href: 'https://developers.google.com/recaptcha/docs/faq',
          },
        ],
      },
      {
        id: 'delivery',
        title: 'How to manage or remove stored data',
        paragraphs: [
          'In your browser settings, find the privacy or site-data controls, search for markevance.com and remove its stored data. This resets your appearance choice and can require you to sign in again. Blocking browser storage may prevent the client portal from working. You can still read the public information pages.',
          'To remove a copy of a report you downloaded, delete the file from your device. To ask about an enquiry or account record held by Markevance, use the contact in the Privacy Policy. Clearing browser storage only affects data on that device. Data set on a provider’s own domain can be managed separately in browser settings.',
        ],
        links: [
          {
            label: 'Read the Privacy Policy',
            href: '/privacy-policy/',
          },
        ],
      },
      {
        id: 'future-tracking',
        title: 'Analytics and future changes',
        paragraphs: [
          'The public site currently loads no optional analytics or advertising tags. Client reports can use aggregated figures from an authorised Google Analytics or Search Console property through a server-side connection. Viewing a report does not add a Google Analytics tag to your browser.',
          'If we introduce optional tracking, we will update this policy to identify the provider, purpose and duration and provide the choices required before activation. Questions about a stored item can be sent to Bishnu Nakarmi at growwith@markevance.com.',
        ],
        links: [
          {
            label: 'Email growwith@markevance.com',
            href: 'mailto:growwith@markevance.com',
          },
        ],
      },
    ],
  },
];
