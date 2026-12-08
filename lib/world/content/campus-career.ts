import { CONSENT, HONEST, NO_PII, area, file, form, line, link, video, type SeedMission } from './types'

/*
 * Career & Employability pathway, weeks 1–8, following the PM blueprint
 * ("Hubnovo Competition: Step-by-Step Format", 30 Nov 2026):
 *   Stage 1 Discover: Module 1 Career Discovery & Future Skills (wk 1–2),
 *                     Module 2 Digital & AI Work Skills (wk 3–4)
 *   Stage 2 Build:    Module 3 Communication & Professional Identity (wk 5–6),
 *                     Module 4 Problem Solving & Project Delivery (wk 7–8)
 * Three quests a week: Play (Mon, a game with a micro-lesson, counts towards
 * skills), Do (Wed, one real-world task, counts towards evidence) and Show
 * (Sun, judged, mandatory, counts towards applied work, ends with a
 * reflection). DRAFT for the curriculum lead to edit in admin. Answer keys
 * are server-only.
 */

const CLUSTERS = [
    { id: 'tech', label: 'Tech & digital' },
    { id: 'creative', label: 'Creative & media' },
    { id: 'business', label: 'Business & finance' },
    { id: 'public', label: 'Public service & policy' },
    { id: 'green', label: 'Green & agriculture' },
    { id: 'social', label: 'Health, education & social' },
]
const opts = (labels: string[]) => labels.map((label, i) => ({ id: CLUSTERS[i].id, label }))

export const CAREER_STAGE1: SeedMission[] = [
    // ─── Week 1 — Module 1: strengths and career clusters ────────────────────
    {
        key: 'c-w1-d1', pathway: 'career', week: 1, day: 1, kind: 'quiz', bucket: 'skills', reviewMode: 'auto', estMinutes: 10, xp: 100, tokens: 10,
        title: 'Skill Compass: strengths, interests & values',
        lesson: { title: 'Strengths, interests and values', minutes: 10, body: `Careers fit best where three things meet: what you are good at (strengths), what you enjoy (interests) and what matters to you (values).

- Strengths are things you do well and get better at quickly, like explaining ideas, fixing things or organising people.
- Interests are topics you would explore even if nobody paid you.
- Values are what you need from work: security, creativity, helping people, money, freedom.

Careers also come in families called clusters, for example tech and digital, creative and media, business and finance, public service, green and agriculture, and health, education and social care. Most clusters have many entry routes, not just one degree.

Answer the Skill Compass honestly. There are no right answers; it points you to clusters worth exploring this week.` },
        story: 'Welcome to the Career District! Before you explore, the Skill Compass needs to know what drives you. There are no right or wrong answers — answer honestly.',
        config: {
            graded: false,
            questions: [
                { id: 'q1', prompt: 'On a free Saturday, which would you most enjoy?', options: opts(['Building or fixing something on a computer', 'Designing, writing or filming something', 'Selling or organising a small event', 'Volunteering for a community cause', 'Gardening or a clean-up project', 'Teaching or caring for someone']) },
                { id: 'q2', prompt: 'Which school subject felt most natural?', options: opts(['Maths / computing', 'Art / literature', 'Commerce / economics', 'Government / civic education', 'Agric / geography', 'Biology / health science']) },
                { id: 'q3', prompt: 'Friends usually come to you for…', options: opts(['Tech help', 'Creative ideas', 'Money or business advice', 'Fair decisions and rules', 'Practical, outdoor know-how', 'Listening and support']) },
                { id: 'q4', prompt: 'Which problem would you most like to solve?', options: opts(['Slow, broken digital services', 'Stories that never get told', 'Small businesses that fail', 'Weak public services', 'Climate and food insecurity', 'Poor access to health or schools']) },
                { id: 'q5', prompt: 'Your ideal workday is mostly…', options: opts(['Solving technical puzzles', 'Making and presenting things', 'Negotiating and planning', 'Serving the public', 'Working outdoors or with nature', 'Helping people one-on-one']) },
                { id: 'q6', prompt: 'Which value matters most to you at work?', options: opts(['Innovation', 'Self-expression', 'Financial growth', 'Justice and fairness', 'Sustainability', 'Compassion']) },
                { id: 'q7', prompt: 'Which tool would you pick up first?', options: opts(['A laptop', 'A camera or sketchbook', 'A spreadsheet', 'A policy report', 'A soil test kit', 'A first-aid kit']) },
                { id: 'q8', prompt: 'You learn best by…', options: opts(['Trying and debugging', 'Creating examples', 'Case studies of real businesses', 'Debates and discussions', 'Field visits', 'Helping and observing people']) },
                { id: 'q9', prompt: 'Which achievement would make you proudest?', options: opts(['Launching an app', 'A viral campaign or film', 'Hiring my first staff', 'A law or programme that helps millions', 'A thriving farm or green project', 'Students or patients who thrive']) },
                { id: 'q10', prompt: 'In a group project you usually…', options: opts(['Handle the technical parts', 'Make it look and sound good', 'Keep budget and timeline', 'Make sure everyone is treated fairly', 'Handle logistics and materials', 'Keep the team motivated']) },
                { id: 'q11', prompt: 'Which news headline would you click first?', options: opts(['“New AI tool launched”', '“Nollywood breaks record”', '“Startup raises funding”', '“New youth policy announced”', '“Farmers adopt solar irrigation”', '“Free clinic opens in town”']) },
                { id: 'q12', prompt: 'Which sounds most like you?', options: opts(['Curious and logical', 'Imaginative and expressive', 'Ambitious and practical', 'Principled and responsible', 'Hands-on and patient', 'Caring and people-focused']) },
            ],
        },
    },
    {
        key: 'c-w1-d6', pathway: 'career', week: 1, day: 3, kind: 'evidence', bucket: 'evidence', reviewMode: 'ai', rubricKey: 'evidence', estMinutes: 20, xp: 200, tokens: 20,
        title: 'Talk to a professional',
        story: 'Find someone who works in a career cluster you are curious about and ask them about their work, in person or by call. Snap a photo of your notes, then tell us the most surprising thing you learned.',
        config: form([
            file('notes', 'A photo of your notes (or a PDF)', ['image', 'pdf'], { required: true }),
            line('surprise', 'The most surprising thing they told you'),
        ], { checklist: [CONSENT, NO_PII] }),
    },
    {
        key: 'c-w1-d7', pathway: 'career', week: 1, day: 7, kind: 'boss', bucket: 'applied', reviewMode: 'human', rubricKey: 'boss', estMinutes: 25, xp: 500, tokens: 20, mandatory: true,
        title: 'Boss challenge: Career Map',
        story: 'Show your career map: the career clusters you explored this week and the one path you will explore next.',
        badge: { key: 'career-explorer', label: 'Career Explorer' },
        config: form([
            file('map', 'Your career map: a photo, drawing or slide', ['image', 'pdf'], { required: true }),
            area('choice', 'The one path you’ll explore next, and why', 20, { maxWords: 150 }),
            line('reflection', 'Reflection: what surprised you most about yourself this week?'),
        ], { checklist: [HONEST] }),
    },

    // ─── Week 2 — Module 1: workplace trends and your 90-day plan ────────────
    {
        key: 'c-w2-d1', pathway: 'career', week: 2, day: 1, kind: 'sort', bucket: 'skills', reviewMode: 'auto', estMinutes: 10, xp: 100, tokens: 10,
        title: 'Future-of-Work Dome: changing vs durable',
        lesson: { title: 'How work is changing', minutes: 12, body: `Technology changes tasks faster than it changes whole jobs. Routine, rule-based tasks (typing up forms, sorting emails, basic bookkeeping) are the first to be automated or done with AI.

Durable skills stay valuable because they need human judgement:

- communicating and calming people down
- solving messy problems with no clear rules
- leading, mentoring and working in teams
- making ethical decisions

The World Economic Forum’s Future of Jobs reports list analytical thinking, creative thinking, resilience and technology literacy among the fastest-growing skills. The best career plans mix a durable human skill with a practical digital one.` },
        story: 'Sort each work task: is it likely to change a lot with automation and AI, or is it a durable human skill that stays valuable?',
        config: {
            prompt: 'Drag each item into the right group.',
            bins: [{ id: 'changing', label: 'Changing fast with AI/automation' }, { id: 'durable', label: 'Durable human skill' }],
            items: [
                { id: 'i1', label: 'Typing up handwritten forms' }, { id: 'i2', label: 'Calming an upset customer' },
                { id: 'i3', label: 'Basic bookkeeping entries' }, { id: 'i4', label: 'Leading a team through change' },
                { id: 'i5', label: 'Translating simple documents' }, { id: 'i6', label: 'Negotiating a fair deal' },
                { id: 'i7', label: 'Scheduling routine appointments' }, { id: 'i8', label: 'Creative problem solving' },
                { id: 'i9', label: 'Sorting emails into folders' }, { id: 'i10', label: 'Ethical judgement' },
                { id: 'i11', label: 'Writing first-draft product descriptions' }, { id: 'i12', label: 'Mentoring a new colleague' },
            ],
        },
        answerKey: { correct: { i1: 'changing', i2: 'durable', i3: 'changing', i4: 'durable', i5: 'changing', i6: 'durable', i7: 'changing', i8: 'durable', i9: 'changing', i10: 'durable', i11: 'changing', i12: 'durable' } },
    },
    {
        key: 'c-w2-d6', pathway: 'career', week: 2, day: 3, kind: 'evidence', bucket: 'evidence', reviewMode: 'ai', rubricKey: 'evidence', estMinutes: 30, xp: 200, tokens: 20,
        title: 'Job advert detective',
        story: 'Find three real job adverts in the career cluster you chose (Hubnovo Jobs, LinkedIn, Jobberman or a company website). Screenshot them and spot the skill that keeps coming up.',
        config: form([
            file('adverts', 'Screenshots of the three adverts (or a PDF)', ['image', 'pdf'], { required: true }),
            line('top_skill', 'The skill that appears most, and whether you have it yet'),
        ], { checklist: [HONEST] }),
    },
    {
        key: 'c-w2-d7', pathway: 'career', week: 2, day: 7, kind: 'boss', bucket: 'applied', reviewMode: 'human', rubricKey: 'boss', estMinutes: 30, xp: 750, tokens: 30, mandatory: true,
        title: 'Boss challenge: Your 90-day plan',
        story: 'Turn what you learned into a plan: one SMART goal for the next 90 days and the weekly steps that get you there. This becomes the first page of your career passport.',
        badge: { key: 'future-skills', label: 'Future Skills' },
        config: form([
            area('goal', 'Your 90-day goal (Specific, Measurable, Achievable, Relevant, Time-bound)', 12, { maxWords: 80 }),
            file('plan', 'Your 90-day plan: weekly steps on a page, slide or sheet', ['image', 'pdf'], { required: true }),
            line('reflection', 'Reflection: which durable skill will you build alongside this plan?'),
        ], { checklist: [HONEST] }),
    },

    // ─── Week 3 — Module 2: AI and digital productivity ──────────────────────
    {
        key: 'c-w2-d2', pathway: 'career', week: 3, day: 1, kind: 'quiz', bucket: 'skills', reviewMode: 'auto', estMinutes: 10, xp: 100, tokens: 10,
        title: 'AI check: spot what the assistant got wrong',
        lesson: { title: 'Using AI responsibly at work', minutes: 12, body: `AI assistants are fast but they can be wrong with full confidence, repeat bias from their training data, and leak whatever you paste into them.

Three rules for work:

- Check facts against a trusted source before you use them.
- Never paste personal data, customer details, passwords or confidential company files into a public AI tool.
- Edit the output in your own words and take responsibility for it. You are the author, not the tool.

Spot bias: if an answer stereotypes a group of people, reject it. Used well, AI saves time on first drafts, summaries and ideas.` },
        story: 'An AI assistant wrote: “Nigeria has 50 states. To apply for a job, always share your BVN and home address in your CV. Men make better engineers.” Spot the problems.',
        config: {
            graded: true,
            questions: [
                { id: 'q1', prompt: '“Nigeria has 50 states” is…', options: [{ id: 'a', label: 'Correct' }, { id: 'b', label: 'A factual error — Nigeria has 36 states and the FCT' }, { id: 'c', label: 'An opinion' }] },
                { id: 'q2', prompt: 'Sharing your BVN and home address in a CV is…', options: [{ id: 'a', label: 'Good practice' }, { id: 'b', label: 'A privacy and fraud risk' }, { id: 'c', label: 'Required by law' }] },
                { id: 'q3', prompt: '“Men make better engineers” is an example of…', options: [{ id: 'a', label: 'A verified fact' }, { id: 'b', label: 'Bias / stereotype' }, { id: 'c', label: 'A helpful tip' }] },
                { id: 'q4', prompt: 'The best way to use an AI answer at work is to…', options: [{ id: 'a', label: 'Copy it directly' }, { id: 'b', label: 'Check facts against trusted sources and edit it' }, { id: 'c', label: 'Never use AI' }] },
                { id: 'q5', prompt: 'Which should you NEVER paste into a public AI tool?', options: [{ id: 'a', label: 'A public news article' }, { id: 'b', label: 'Customers’ personal data or passwords' }, { id: 'c', label: 'A grammar question' }] },
            ],
        },
        answerKey: { correct: { q1: 'b', q2: 'b', q3: 'b', q4: 'b', q5: 'b' } },
    },
    {
        key: 'c-w3-do', pathway: 'career', week: 3, day: 3, kind: 'evidence', bucket: 'evidence', reviewMode: 'ai', rubricKey: 'evidence', estMinutes: 35, xp: 200, tokens: 20,
        title: 'Build a budget spreadsheet',
        story: 'In Google Sheets or Excel, build a simple monthly budget for a student, a club or a small shop: money in, money out, and a total that uses a formula.',
        config: form([
            file('sheet', 'A screenshot of your spreadsheet (formulas visible if you can)', ['image', 'pdf'], { required: true }),
            line('formula', 'One formula you used and what it calculates'),
        ], { checklist: [HONEST] }),
    },
    {
        key: 'c-w3-show', pathway: 'career', week: 3, day: 7, kind: 'boss', bucket: 'applied', reviewMode: 'human', rubricKey: 'boss', estMinutes: 30, xp: 1000, tokens: 40, mandatory: true,
        title: 'Boss challenge: AI at work, done right',
        story: 'Use an AI assistant for one real work task (a summary, an email or a plan). Show what it gave you, what you fact-checked and changed, and the final version you would send.',
        badge: { key: 'ai-smart', label: 'AI Smart' },
        config: form([
            file('before_after', 'The AI’s draft and your final version (screenshots or a PDF)', ['image', 'pdf'], { required: true }),
            area('checks', 'What you checked, corrected or removed, and why', 20, { maxWords: 150 }),
            line('reflection', 'Reflection: when would you NOT use AI for this task?'),
        ], { checklist: [HONEST, NO_PII] }),
    },

    // ─── Week 4 — Module 2: digital basics and your task portfolio ───────────
    {
        key: 'c-w2-d3', pathway: 'career', week: 4, day: 1, kind: 'quiz', bucket: 'skills', reviewMode: 'auto', estMinutes: 15, xp: 100, tokens: 10,
        title: 'Digital skills check',
        lesson: { title: 'Digital basics every employer expects', minutes: 15, body: `Most entry-level jobs now assume a few digital basics:

- Spreadsheets: SUM, AVERAGE and simple charts. A line chart shows change over time.
- Email: a clear subject line, a greeting, short paragraphs and a sign-off.
- Files: share one cloud link with the right permissions instead of sending many copies.
- Meetings: mute when you are not speaking, use the chat for links.

Cyber hygiene keeps you and your employer safe:

- Use a long, unique passphrase for each account and turn on two-step verification.
- Treat surprise messages asking you to “verify” your bank or login as phishing. Contact the bank or company directly.
- Banks never ask for your PIN, password or BVN by chat or call.` },
        story: 'Rotate through the digital tools, communication and data stations. Each answer adds to your diagnostic score.',
        config: {
            graded: true,
            questions: [
                { id: 'q1', prompt: 'In a spreadsheet, which formula adds cells A1 to A10?', options: [{ id: 'a', label: '=ADD(A1:A10)' }, { id: 'b', label: '=SUM(A1:A10)' }, { id: 'c', label: '=TOTAL(A1-A10)' }] },
                { id: 'q2', prompt: 'The best subject line for a job application email is…', options: [{ id: 'a', label: '“Hi”' }, { id: 'b', label: '“Application: Junior Data Analyst — Ada Obi”' }, { id: 'c', label: '“URGENT!!!”' }] },
                { id: 'q3', prompt: 'A strong password is…', options: [{ id: 'a', label: 'Your birthday' }, { id: 'b', label: 'A long passphrase with mixed characters, unique per site' }, { id: 'c', label: '“password123”' }] },
                { id: 'q4', prompt: 'Sales were ₦200k, ₦250k and ₦300k over three months. The average is…', options: [{ id: 'a', label: '₦250k' }, { id: 'b', label: '₦750k' }, { id: 'c', label: '₦300k' }] },
                { id: 'q5', prompt: 'You get an email asking you to “verify your bank login” via a link. You should…', options: [{ id: 'a', label: 'Click and log in quickly' }, { id: 'b', label: 'Treat it as phishing and contact the bank directly' }, { id: 'c', label: 'Forward it to friends' }] },
                { id: 'q6', prompt: 'To share a large file with a team, the best option is…', options: [{ id: 'a', label: 'A shared cloud folder link with the right permissions' }, { id: 'b', label: 'Printing it' }, { id: 'c', label: 'Splitting it across 20 WhatsApp messages' }] },
                { id: 'q7', prompt: 'Which chart best shows change over time?', options: [{ id: 'a', label: 'Pie chart' }, { id: 'b', label: 'Line chart' }, { id: 'c', label: 'Word cloud' }] },
                { id: 'q8', prompt: 'In a video meeting you should…', options: [{ id: 'a', label: 'Mute when not speaking and use the chat for links' }, { id: 'b', label: 'Keep your mic open in a noisy place' }, { id: 'c', label: 'Join late without notice' }] },
            ],
        },
        answerKey: { correct: { q1: 'b', q2: 'b', q3: 'b', q4: 'a', q5: 'b', q6: 'a', q7: 'b', q8: 'a' } },
    },
    {
        key: 'c-w4-do', pathway: 'career', week: 4, day: 3, kind: 'evidence', bucket: 'evidence', reviewMode: 'ai', rubricKey: 'evidence', estMinutes: 35, xp: 200, tokens: 20,
        title: 'Solve a real task digitally',
        story: 'Pick a small real task (an event schedule, a club sign-up form, a shared to-do list) and do it with a digital tool: Google Docs, Sheets, Forms or Canva. Share it safely.',
        config: form([
            file('task', 'A screenshot or PDF of what you made', ['image', 'pdf'], { required: true }),
            line('who', 'Who used it, and what it saved them'),
            link('task_link', 'Optional: a view-only link', { required: false }),
        ], { checklist: [HONEST, NO_PII] }),
    },
    {
        key: 'c-w4-d7', pathway: 'career', week: 4, day: 7, kind: 'boss', bucket: 'applied', reviewMode: 'human', rubricKey: 'showcase', estMinutes: 30, xp: 1500, tokens: 60, mandatory: true,
        title: 'Stage 1 finale: Digital task portfolio',
        story: 'Bring your Stage 1 work together in one folder: your career map, 90-day plan, AI task and digital tasks. Judges score it, and your Stage 1 certificate unlocks when you pass.',
        badge: { key: 'career-stage1', label: 'Career Stage 1 Complete' },
        config: form([
            link('portfolio', 'Link to your portfolio folder (view-only)', { required: true }),
            area('journey', 'What changed for you in Stage 1, with one example', 30, { maxWords: 200 }),
            line('reflection', 'Reflection: what will you do differently in Stage 2?'),
        ], { checklist: [HONEST, NO_PII] }),
    },
]
