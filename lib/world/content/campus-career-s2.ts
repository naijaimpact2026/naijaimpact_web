import { HONEST, NO_PII, area, file, form, line, link, video, type SeedMission } from './types'

/*
 * Career & Employability pathway — Stage 2 "Build" (weeks 5–8), PM blueprint:
 *   Module 3 Communication & Professional Identity (wk 5–6): client email
 *     role-play, CV and a 60-second introduction. Unlock: CV, profile, video.
 *   Module 4 Problem Solving & Project Delivery (wk 7–8): a sprint with
 *     deadlines, budgets and changing client requests. Unlock: project brief
 *     and completed artifact.
 * DRAFT for the curriculum lead to edit in admin.
 */

export const CAREER_STAGE2: SeedMission[] = [
    // ─── Week 5 — Module 3: your CV ──────────────────────────────────────────
    {
        key: 'c-w3-play', pathway: 'career', week: 5, day: 1, kind: 'quiz', bucket: 'skills', reviewMode: 'auto', estMinutes: 8, xp: 100, tokens: 10,
        title: 'CV Clinic: spot the strong CV',
        lesson: { title: 'What makes a CV stand out', minutes: 12, body: `A recruiter often spends less than a minute on a CV. Make every line earn its place:

- One page for an entry-level role, with clear headings: profile, education, experience, skills.
- Start lines with action words and show results: “Organised a 50-person event” beats “responsible for events”.
- Projects, volunteering, clubs and side gigs are real experience.
- Leave out your BVN, home address, religion and anything you cannot prove.
- Use a professional email address and save the CV as a PDF.

Tailor it: read the job advert and move your most relevant points to the top.` },
        story: 'The CV Clinic is busy today. Help the recruiter spot what makes a CV stand out, and what gets it thrown away.',
        config: {
            graded: true,
            questions: [
                { id: 'q1', prompt: 'Which CV line is strongest?', options: [{ id: 'a', label: 'Hardworking team player with good skills' }, { id: 'b', label: 'Led a 5-person class project that raised ₦120,000 for a school library' }, { id: 'c', label: 'I am a very passionate person' }] },
                { id: 'q2', prompt: 'What should you leave OFF your CV?', options: [{ id: 'a', label: 'A short skills list' }, { id: 'b', label: 'Volunteering you did' }, { id: 'c', label: 'Your BVN, home address and religion' }] },
                { id: 'q3', prompt: 'For an entry-level role, your CV should usually be…', options: [{ id: 'a', label: 'One page with clear headings' }, { id: 'b', label: 'Five pages with every certificate' }, { id: 'c', label: 'A paragraph in an email' }] },
                { id: 'q4', prompt: 'Which email address looks most professional?', options: [{ id: 'a', label: 'sweetbabe2004@…' }, { id: 'b', label: 'kingofvibes@…' }, { id: 'c', label: 'ada.obi@…' }] },
                { id: 'q5', prompt: 'You helped run a church or mosque event. On your CV it is…', options: [{ id: 'a', label: 'Not worth adding' }, { id: 'b', label: 'Real experience: say what you did and the result' }, { id: 'c', label: 'Something to turn into a fake job title' }] },
                { id: 'q6', prompt: 'Before you send a CV you should…', options: [{ id: 'a', label: 'Proofread it and tailor it to the job' }, { id: 'b', label: 'Send the same one everywhere without reading it' }, { id: 'c', label: 'Add a made-up reference to look serious' }] },
            ],
        },
        answerKey: { correct: { q1: 'b', q2: 'c', q3: 'a', q4: 'c', q5: 'b', q6: 'a' } },
    },
    {
        key: 'c-w3-d3', pathway: 'career', week: 5, day: 3, kind: 'evidence', bucket: 'evidence', reviewMode: 'ai', rubricKey: 'evidence', estMinutes: 40, xp: 200, tokens: 20,
        title: 'Your one-page CV',
        story: 'Build a one-page CV from real experience: school projects, volunteering and side gigs all count. No inflated claims.',
        config: form([
            file('cv', 'Your one-page CV (PDF)', ['pdf'], { required: true }),
            line('proud', 'The CV line you’re proudest of, and what proves it'),
        ], { checklist: [HONEST, NO_PII] }),
    },
    {
        key: 'c-w5-show', pathway: 'career', week: 5, day: 7, kind: 'boss', bucket: 'applied', reviewMode: 'human', rubricKey: 'boss', estMinutes: 25, xp: 600, tokens: 25, mandatory: true,
        title: 'Boss challenge: Reply to the client',
        story: 'A client writes: “We booked your team for a 50-person workshop on Friday. Now we need it moved to Thursday and our budget is 20% smaller. Can you still do it?” Write the professional email you would send back.',
        badge: { key: 'clear-communicator', label: 'Clear Communicator' },
        config: form([
            area('email', 'Your email reply (subject line, greeting, clear answer, next step, sign-off)', 60, { maxWords: 250 }),
            line('trade_off', 'The one trade-off you offered the client, and why'),
            line('reflection', 'Reflection: what is hardest for you about writing to clients?'),
        ], { checklist: [HONEST] }),
    },

    // ─── Week 6 — Module 3: professional identity ────────────────────────────
    {
        key: 'c-w6-play', pathway: 'career', week: 6, day: 1, kind: 'scenario', bucket: 'skills', reviewMode: 'auto', estMinutes: 12, xp: 100, tokens: 10,
        title: 'Email role-play: the tricky client',
        lesson: { title: 'Writing to clients and managers', minutes: 12, body: `Professional messages are short, clear and kind. A simple pattern works almost every time:

- Subject: say what it is about (“Workshop date change: options for Thursday”).
- Open: greet them and acknowledge their request or problem.
- Answer: give the clear answer or the options, with any cost or trade-off.
- Next step: say exactly what happens next and by when.
- Close: thank them and sign off with your name.

Stay calm when a client is upset. Repeat what you understood, avoid blaming, and never promise what you cannot deliver.` },
        story: 'You run events for a small agency. A client keeps changing their mind. Pick the most professional reply each time.',
        config: {
            intro: 'Choose the best reply.',
            start: 'e1',
            nodes: [
                { id: 'e1', text: 'The client emails at 9pm: “The venue is terrible, fix it now!!”', choices: [
                    { id: 'e1a', label: '“I’m sorry the venue isn’t right. I’ll call two alternatives first thing tomorrow and send you options by 11am.”', next: 'e2' },
                    { id: 'e1b', label: '“You chose the venue, not us.”', next: 'e2' },
                    { id: 'e1c', label: 'Ignore it until Monday.', next: 'e2' },
                ] },
                { id: 'e2', text: 'They ask for an extra session that would cost ₦80,000 more. Your reply:', choices: [
                    { id: 'e2a', label: '“Happy to add it. It costs ₦80,000 extra; shall I send an updated quote for approval?”', next: 'e3' },
                    { id: 'e2b', label: 'Add it for free and lose money.', next: 'e3' },
                    { id: 'e2c', label: '“That’s impossible.”', next: 'e3' },
                ] },
                { id: 'e3', text: 'You made a mistake on the invoice. What do you send?', choices: [
                    { id: 'e3a', label: '“I made an error on the invoice. Here is the corrected one; sorry for the confusion.”' },
                    { id: 'e3b', label: 'Quietly send a new invoice with no note.' },
                    { id: 'e3c', label: 'Blame the accounts software.' },
                ] },
            ],
        },
        answerKey: { scores: { e1a: 100, e1b: 0, e1c: 10, e2a: 100, e2b: 30, e2c: 10, e3a: 100, e3b: 40, e3c: 0 } },
    },
    {
        key: 'c-w3-d4', pathway: 'career', week: 6, day: 3, kind: 'video', bucket: 'evidence', reviewMode: 'ai', rubricKey: 'evidence', estMinutes: 20, xp: 200, tokens: 20,
        title: 'Your 60-second introduction',
        story: 'Record a 60-second professional introduction on your phone: who you are, what you are good at, and what you are looking for. Practise it on one real person first.',
        config: form([
            video('intro', 'Your 60-second introduction', 75),
            line('feedback', 'What the person you practised with said'),
        ]),
    },
    {
        key: 'c-w3-d7', pathway: 'career', week: 6, day: 7, kind: 'boss', bucket: 'applied', reviewMode: 'human', rubricKey: 'boss', estMinutes: 25, xp: 800, tokens: 30, mandatory: true,
        title: 'Boss challenge: Brand Studio',
        story: 'Show your professional identity: a short, honest bio and your portfolio or LinkedIn profile. Together with your CV and video introduction, this is your profile pack.',
        badge: { key: 'brand-builder', label: 'Brand Builder' },
        config: form([
            area('bio', 'Your professional bio (honest, 40–150 words)', 40, { maxWords: 150 }),
            link('portfolio', 'Your portfolio or LinkedIn link', { required: true }),
            line('reflection', 'Reflection: how would a recruiter describe you after reading this?'),
        ], { checklist: [HONEST, NO_PII] }),
    },

    // ─── Week 7 — Module 4: plan a project ───────────────────────────────────
    {
        key: 'c-w7-play', pathway: 'career', week: 7, day: 1, kind: 'scenario', bucket: 'skills', reviewMode: 'auto', estMinutes: 15, xp: 100, tokens: 10,
        title: 'Project sprint: the changing brief',
        lesson: { title: 'Scope, time and budget', minutes: 15, body: `Every project balances three things: what you deliver (scope), when (time) and what it costs (budget). Change one and the others move.

- Write a short brief first: the goal, who it is for, what “done” looks like, the deadline and the budget.
- Break the work into small tasks with owners and dates.
- When the client changes the brief, say what it does to time or cost, then agree the change in writing.
- Share progress early, especially bad news.

Small projects fail more often from unclear goals and silent delays than from hard work.` },
        story: 'Your squad is producing a short promo video for a local shop in two weeks with ₦50,000. The brief keeps moving. Make the calls.',
        config: {
            intro: 'You are the project lead.',
            start: 'p1',
            nodes: [
                { id: 'p1', text: 'Day 1: the brief only says “make a nice video”. What do you do first?', choices: [
                    { id: 'p1a', label: 'Agree the goal, audience, length, deadline and budget in a one-page brief.', next: 'p2' },
                    { id: 'p1b', label: 'Start filming straight away.', next: 'p2' },
                    { id: 'p1c', label: 'Wait for the client to send more details.', next: 'p2' },
                ] },
                { id: 'p2', text: 'Week 1: the client now wants a second, longer version for free.', choices: [
                    { id: 'p2a', label: 'Explain it adds 4 days and ₦20,000, and offer a trimmed second cut within budget.', next: 'p3' },
                    { id: 'p2b', label: 'Agree and work nights.', next: 'p3' },
                    { id: 'p2c', label: 'Refuse and stop replying.', next: 'p3' },
                ] },
                { id: 'p3', text: 'A teammate falls sick two days before the deadline.', choices: [
                    { id: 'p3a', label: 'Re-plan the tasks, tell the client early, and protect the most important deliverable.' },
                    { id: 'p3b', label: 'Say nothing and hope it works out.' },
                    { id: 'p3c', label: 'Miss the deadline without warning.' },
                ] },
            ],
        },
        answerKey: { scores: { p1a: 100, p1b: 10, p1c: 30, p2a: 100, p2b: 30, p2c: 0, p3a: 100, p3b: 10, p3c: 0 } },
    },
    {
        key: 'c-w7-do', pathway: 'career', week: 7, day: 3, kind: 'evidence', bucket: 'evidence', reviewMode: 'ai', rubricKey: 'evidence', estMinutes: 40, xp: 200, tokens: 20,
        title: 'Write a real project brief',
        story: 'Pick a small real project you can finish next week, ideally with your squad: a club event, a clean-up, a poster campaign, a simple website for someone. Write a one-page brief and get the person it is for to agree it.',
        config: form([
            file('brief', 'Your one-page brief: goal, audience, deliverable, deadline, budget, who does what', ['image', 'pdf'], { required: true }),
            line('client', 'Who it is for, and what they said about the brief'),
        ], { checklist: [HONEST, NO_PII] }),
    },
    {
        key: 'c-w7-show', pathway: 'career', week: 7, day: 7, kind: 'boss', bucket: 'applied', reviewMode: 'human', rubricKey: 'boss', estMinutes: 30, xp: 1000, tokens: 40, mandatory: true,
        title: 'Boss challenge: Sprint plan',
        story: 'Show the plan that gets your project done: tasks, owners, dates and budget, plus the biggest risk and what you will do if it happens.',
        badge: { key: 'project-planner', label: 'Project Planner' },
        config: form([
            file('plan', 'Your sprint plan (timeline and budget)', ['image', 'pdf'], { required: true }),
            area('risk', 'Your biggest risk and your back-up plan', 15, { maxWords: 120 }),
            line('reflection', 'Reflection: what did planning change about how you’ll do the project?'),
        ], { checklist: [HONEST] }),
    },

    // ─── Week 8 — Module 4: deliver it ───────────────────────────────────────
    {
        key: 'c-w8-play', pathway: 'career', week: 8, day: 1, kind: 'quiz', bucket: 'skills', reviewMode: 'auto', estMinutes: 10, xp: 100, tokens: 10,
        title: 'Delivery check: finishing well',
        lesson: { title: 'Delivering when things change', minutes: 12, body: `Delivery is where good plans meet real life. Strong deliverers:

- Track progress against the plan every few days, not at the end.
- Spot scope creep: new requests that sneak in without changing the deadline or budget.
- Escalate early. A problem shared on day 3 is easier to fix than one hidden until day 10.
- Check the result against the brief before handing it over.
- Close the project: thank people, share what worked and what you would change.

Employers notice people who finish what they start and are honest about what went wrong.` },
        story: 'Six quick calls a good project lead makes in the last week.',
        config: {
            graded: true,
            questions: [
                { id: 'q1', prompt: 'Halfway through, you are behind schedule. Best move?', options: [{ id: 'a', label: 'Tell the client and agree what to cut or move' }, { id: 'b', label: 'Hide it and hope to catch up' }, { id: 'c', label: 'Add more features to impress them' }] },
                { id: 'q2', prompt: '“Scope creep” means…', options: [{ id: 'a', label: 'The budget going down' }, { id: 'b', label: 'Extra requests sneaking in without changing time or cost' }, { id: 'c', label: 'A slow team member' }] },
                { id: 'q3', prompt: 'You spent ₦45,000 of a ₦50,000 budget with two tasks left. You…', options: [{ id: 'a', label: 'Keep spending and explain later' }, { id: 'b', label: 'Review what is left, find cheaper options and tell the client' }, { id: 'c', label: 'Stop the project' }] },
                { id: 'q4', prompt: 'Before handing over the work you should…', options: [{ id: 'a', label: 'Check it against the brief' }, { id: 'b', label: 'Send it as fast as possible' }, { id: 'c', label: 'Ask a friend if it looks nice' }] },
                { id: 'q5', prompt: 'A good project update is…', options: [{ id: 'a', label: 'Long and detailed' }, { id: 'b', label: 'Only sent when everything is perfect' }, { id: 'c', label: 'Short: done, next, any blockers' }] },
                { id: 'q6', prompt: 'After the project, the most useful thing to write down is…', options: [{ id: 'a', label: 'What worked and what you would change next time' }, { id: 'b', label: 'Who was to blame' }, { id: 'c', label: 'Nothing, it is finished' }] },
            ],
        },
        answerKey: { correct: { q1: 'a', q2: 'b', q3: 'b', q4: 'a', q5: 'c', q6: 'a' } },
    },
    {
        key: 'c-w8-do', pathway: 'career', week: 8, day: 3, kind: 'evidence', bucket: 'evidence', reviewMode: 'ai', rubricKey: 'evidence', estMinutes: 45, xp: 200, tokens: 20,
        title: 'Deliver the project',
        story: 'Finish the project from your brief and hand it over. Show the finished artifact: photos, the file, or a link.',
        config: form([
            file('artifact', 'The finished work (photos, file or PDF)', ['image', 'pdf', 'video'], { required: true }),
            line('feedback', 'What the person it was for said when they received it'),
            link('artifact_link', 'Optional: a link to it', { required: false }),
        ], { checklist: [HONEST, NO_PII] }),
    },
    {
        key: 'c-w8-show', pathway: 'career', week: 8, day: 7, kind: 'boss', bucket: 'applied', reviewMode: 'human', rubricKey: 'showcase', estMinutes: 30, xp: 1500, tokens: 60, mandatory: true,
        title: 'Stage 2 finale: Project showcase',
        story: 'Present your project from brief to delivery: what you promised, what you delivered, what changed along the way and what you learned. Judges score it, and your Stage 2 certificate unlocks when you pass.',
        badge: { key: 'career-stage2', label: 'Career Stage 2 Complete' },
        config: form([
            video('walkthrough', 'A 2-minute walkthrough of the project', 120),
            area('delivered', 'Brief vs result: what you delivered, what changed and why', 30, { maxWords: 220 }),
            link('pack', 'Link to your profile pack (CV, profile, video introduction)', { required: true }),
            line('reflection', 'Reflection: what kind of work do you want more of after this stage?'),
        ], { checklist: [HONEST, NO_PII] }),
    },
]
