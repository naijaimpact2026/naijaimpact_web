import { HONEST, NO_PII, area, file, form, line, video, type SeedMission } from './types'

/*
 * Enterprise Development pathway — Stage 2 "Build" (weeks 5–8), PM blueprint:
 *   Module 3 Business Model & Legal Basics (wk 5–6): model canvas and a
 *     regulatory scenario. Unlock: business model canvas.
 *   Module 4 Product / Service Prototype (wk 7–8): build and test a digital
 *     prototype or service blueprint. Unlock: prototype and test feedback.
 * DRAFT for the curriculum lead to edit in admin.
 */

export const ENTERPRISE_STAGE2: SeedMission[] = [
    // ─── Week 5 — Module 3: business model ───────────────────────────────────
    {
        key: 'e-w5-play', pathway: 'enterprise', week: 5, day: 1, kind: 'quiz', bucket: 'skills', reviewMode: 'auto', estMinutes: 10, xp: 100, tokens: 10,
        title: 'Business model basics',
        lesson: { title: 'The business model canvas', minutes: 15, body: `A business model explains how you create value for customers and earn money doing it. The Business Model Canvas fits it on one page in nine boxes:

- Customer segments: who you serve.
- Value proposition: the problem you solve for them.
- Channels: how you reach and deliver to them.
- Customer relationships: how you keep them.
- Revenue streams: how they pay you.
- Key activities, key resources and key partners: what it takes to deliver.
- Cost structure: what it costs to run.

Fill it in pencil. Every box is a guess until you test it, and the riskiest box is the one to test next.` },
        story: 'Six quick questions on how a business turns value into money.',
        config: {
            graded: true,
            questions: [
                { id: 'q1', prompt: 'A “value proposition” is…', options: [{ id: 'a', label: 'Your company logo' }, { id: 'b', label: 'The problem you solve and why customers should choose you' }, { id: 'c', label: 'Your bank balance' }] },
                { id: 'q2', prompt: 'For a campus laundry service, which is a “channel”?', options: [{ id: 'a', label: 'A WhatsApp order line and hostel pick-up' }, { id: 'b', label: 'Detergent' }, { id: 'c', label: 'The price list' }] },
                { id: 'q3', prompt: 'Which is a revenue stream?', options: [{ id: 'a', label: 'Rent for the shop' }, { id: 'b', label: 'Monthly subscription fees' }, { id: 'c', label: 'Staff salaries' }] },
                { id: 'q4', prompt: 'Which is part of the cost structure?', options: [{ id: 'a', label: 'Delivery fuel' }, { id: 'b', label: 'Customer referrals' }, { id: 'c', label: 'Your value proposition' }] },
                { id: 'q5', prompt: 'Which box should you test first?', options: [{ id: 'a', label: 'The one you are surest about' }, { id: 'b', label: 'The riskiest guess' }, { id: 'c', label: 'Key partners, always' }] },
                { id: 'q6', prompt: 'A canvas is most useful when it is…', options: [{ id: 'a', label: 'Updated as you learn from customers' }, { id: 'b', label: 'Printed once and framed' }, { id: 'c', label: 'Kept secret from your team' }] },
            ],
        },
        answerKey: { correct: { q1: 'b', q2: 'a', q3: 'b', q4: 'a', q5: 'b', q6: 'a' } },
    },
    {
        key: 'e-w3-d6', pathway: 'enterprise', week: 5, day: 3, kind: 'evidence', bucket: 'evidence', reviewMode: 'ai', rubricKey: 'evidence', estMinutes: 40, xp: 200, tokens: 20,
        title: 'Draft your business model canvas',
        story: 'Fill in all nine boxes of the canvas for your idea, then show it to one potential customer and one person who runs a business. Note what they question.',
        config: form([
            file('canvas', 'Your canvas (photo, Canva or PDF)', ['image', 'pdf'], { required: true }),
            line('riskiest', 'Your riskiest box, and what they said about it'),
        ], { checklist: [HONEST] }),
    },
    {
        key: 'e-w5-show', pathway: 'enterprise', week: 5, day: 7, kind: 'boss', bucket: 'applied', reviewMode: 'human', rubricKey: 'boss', estMinutes: 30, xp: 600, tokens: 25, mandatory: true,
        title: 'Boss challenge: How you’ll make money',
        story: 'Show the money side of your model: your price, your cost per unit, and how many sales a month you need to cover your costs.',
        badge: { key: 'model-maker', label: 'Model Maker' },
        config: form([
            file('numbers', 'Your price, costs and break-even (sheet, photo or PDF)', ['image', 'pdf'], { required: true }),
            area('assumptions', 'Your assumptions: mark the ones you have not tested yet', 15, { maxWords: 150 }),
            line('reflection', 'Reflection: which number worries you most?'),
        ], { checklist: [HONEST] }),
    },

    // ─── Week 6 — Module 3: legal basics ─────────────────────────────────────
    {
        key: 'e-w4-d2', pathway: 'enterprise', week: 6, day: 1, kind: 'scenario', bucket: 'skills', reviewMode: 'auto', estMinutes: 15, xp: 100, tokens: 10,
        title: 'Startup Decision Lab',
        lesson: { title: 'Legal and ethical basics for small businesses', minutes: 15, body: `You do not need a lawyer to start testing an idea, but you do need to know the basics before you sell:

- Register your business name with the Corporate Affairs Commission (CAC) when you start trading under a brand.
- Food, drinks, cosmetics and medicines usually need NAFDAC registration before they can be sold widely.
- The Federal Competition and Consumer Protection Commission (FCCPC) protects customers: no misleading claims, honest pricing and fair refunds.
- If you collect people’s data (phone numbers, emails), the Nigeria Data Protection Act 2023 says you must get consent and keep it safe.
- Tax: register with your state revenue service once you are making regular income.

Rules differ by product and state, so check the official website of each agency. Honesty with customers is both the law and good business.` },
        story: 'Make ethical choices about pricing, quality and promises in a simulated startup.',
        config: {
            intro: 'You run a small skincare brand. Choose wisely.',
            start: 's1',
            nodes: [
                { id: 's1', text: 'A supplier offers cheaper ingredients that aren’t certified safe.', choices: [
                    { id: 's1a', label: 'Decline and keep certified ingredients, even with a lower margin.', next: 's2' },
                    { id: 's1b', label: 'Switch quietly to boost profit.', next: 's2' },
                    { id: 's1c', label: 'Switch but add “natural” to the label.', next: 's2' },
                ] },
                { id: 's2', text: 'An influencer offers to post “I lost 10kg using this cream” for a fee.', choices: [
                    { id: 's2a', label: 'Refuse — the claim is false and misleading.', next: 's3' },
                    { id: 's2b', label: 'Accept — everyone does it.', next: 's3' },
                    { id: 's2c', label: 'Accept but ask for smaller claims.', next: 's3' },
                ] },
                { id: 's3', text: 'A customer reports a skin reaction.', choices: [
                    { id: 's3a', label: 'Apologise, refund, advise seeing a doctor, and review the batch.' },
                    { id: 's3b', label: 'Block the customer.' },
                    { id: 's3c', label: 'Offer a discount if they delete the review.' },
                ] },
            ],
        },
        answerKey: { scores: { s1a: 100, s1b: 0, s1c: 0, s2a: 100, s2b: 0, s2c: 20, s3a: 100, s3b: 0, s3c: 10 } },
    },
    {
        key: 'e-w6-do', pathway: 'enterprise', week: 6, day: 3, kind: 'evidence', bucket: 'evidence', reviewMode: 'ai', rubricKey: 'evidence', estMinutes: 30, xp: 200, tokens: 20,
        title: 'Legal check for your idea',
        story: 'Find out which registrations or permits your business would need (CAC, NAFDAC, state permits, data protection). Use official websites only and screenshot what you found.',
        config: form([
            file('sources', 'Screenshots from the official sources you checked', ['image', 'pdf'], { required: true }),
            line('needs', 'What your business needs before it can sell, and by when'),
        ], { checklist: [HONEST] }),
    },
    {
        key: 'e-w6-show', pathway: 'enterprise', week: 6, day: 7, kind: 'boss', bucket: 'applied', reviewMode: 'human', rubricKey: 'boss', estMinutes: 30, xp: 800, tokens: 30, mandatory: true,
        title: 'Boss challenge: Business model, ready to run',
        story: 'Show your updated canvas and the legal and ethical steps you will take before you sell to anyone.',
        badge: { key: 'by-the-book', label: 'By the Book' },
        config: form([
            file('canvas', 'Your updated business model canvas', ['image', 'pdf'], { required: true }),
            area('legal', 'Your legal and ethical checklist: registrations, honest claims, customer data', 20, { maxWords: 160 }),
            line('reflection', 'Reflection: what changed in your model since Week 5?'),
        ], { checklist: [HONEST] }),
    },

    // ─── Week 7 — Module 4: build a prototype ────────────────────────────────
    {
        key: 'e-w3-play', pathway: 'enterprise', week: 7, day: 1, kind: 'quiz', bucket: 'skills', reviewMode: 'auto', estMinutes: 8, xp: 100, tokens: 10,
        title: 'Prototype Lab: test like a founder',
        lesson: { title: 'Prototype cheaply, learn quickly', minutes: 12, body: `A prototype is a quick, cheap version of your solution built to learn, not to sell. Pick the cheapest one that tests your riskiest question:

- Paper sketches or a Canva mock-up for an app or website.
- A WhatsApp group and a price list for a service.
- A one-day pop-up or a small sample batch for a product.
- A service blueprint: the steps a customer goes through, drawn on one page.

Then watch three to five people try it without help. Where they hesitate or get stuck is your to-do list. Fix the biggest issue, then test again.` },
        story: 'Before you build, learn how founders test ideas cheaply. Six quick calls in the Prototype Lab.',
        config: {
            graded: true,
            questions: [
                { id: 'q1', prompt: 'What is a first prototype for?', options: [{ id: 'a', label: 'To be the finished product' }, { id: 'b', label: 'To learn quickly and cheaply what users need' }, { id: 'c', label: 'To impress investors only' }] },
                { id: 'q2', prompt: 'The cheapest first test of a food-delivery idea is…', options: [{ id: 'a', label: 'A custom app' }, { id: 'b', label: 'A delivery van' }, { id: 'c', label: 'A WhatsApp group and a price list' }] },
                { id: 'q3', prompt: 'In a user test, the strongest evidence is…', options: [{ id: 'a', label: 'What users actually do' }, { id: 'b', label: 'What they say they might do' }, { id: 'c', label: 'Your own opinion' }] },
                { id: 'q4', prompt: 'A tester gets stuck on your sign-up page. You…', options: [{ id: 'a', label: 'Tell them what to click and move on' }, { id: 'b', label: 'Note where they got stuck and fix it before the next test' }, { id: 'c', label: 'Blame the tester' }] },
                { id: 'q5', prompt: 'How many people should you test with first?', options: [{ id: 'a', label: 'Three to five' }, { id: 'b', label: 'A thousand' }, { id: 'c', label: 'None, just launch' }] },
                { id: 'q6', prompt: 'Three of five testers say the price is too high. Next step?', options: [{ id: 'a', label: 'Ignore them' }, { id: 'b', label: 'Double the price' }, { id: 'c', label: 'Test a cheaper option or a better-value bundle' }] },
            ],
        },
        answerKey: { correct: { q1: 'b', q2: 'c', q3: 'a', q4: 'b', q5: 'a', q6: 'c' } },
    },
    {
        key: 'e-w3-d3', pathway: 'enterprise', week: 7, day: 3, kind: 'evidence', bucket: 'evidence', reviewMode: 'ai', rubricKey: 'evidence', estMinutes: 40, xp: 200, tokens: 20,
        title: 'Build a quick prototype',
        story: 'Make a paper sketch, a mock-up or a short demo of your solution. Show it to one person and watch what they do.',
        config: form([
            file('prototype', 'A photo, screenshot, PDF or short video of your prototype', ['image', 'pdf', 'video'], { required: true }),
            line('feedback', 'What happened when someone tried it'),
        ], { checklist: [HONEST] }),
    },
    {
        key: 'e-w7-show', pathway: 'enterprise', week: 7, day: 7, kind: 'boss', bucket: 'applied', reviewMode: 'human', rubricKey: 'boss', estMinutes: 30, xp: 1000, tokens: 40, mandatory: true,
        title: 'Boss challenge: Prototype v1 and test plan',
        story: 'Show your first prototype and your plan to test it with real users next week: who, which tasks you will ask them to try, and what success looks like.',
        badge: { key: 'innovator', label: 'Innovator' },
        config: form([
            video('demo', 'A short demo of prototype v1 (up to 90 seconds)', 90),
            area('test_plan', 'Your test plan: who, which tasks, what success looks like', 20, { maxWords: 150 }),
            line('reflection', 'Reflection: what are you most unsure about in your prototype?'),
        ], { checklist: [HONEST] }),
    },

    // ─── Week 8 — Module 4: test it with users ───────────────────────────────
    {
        key: 'e-w8-play', pathway: 'enterprise', week: 8, day: 1, kind: 'quiz', bucket: 'skills', reviewMode: 'auto', estMinutes: 8, xp: 100, tokens: 10,
        title: 'Reading test feedback',
        lesson: { title: 'Running a user test', minutes: 12, body: `A user test is not a demo. Give the person a task (“Order a lunch pack for tomorrow”) and stay quiet while they try.

- Watch where they hesitate, go back or ask for help.
- Ask them to think aloud.
- Do not defend your design. If they struggle, the design needs work, not the user.
- Count: how many finished the task, and how long it took.
- After three to five tests, fix the issue most people hit, then test again.

Record actions, not opinions: “3 of 5 could not find the price” is far more useful than “they liked the colours”.` },
        story: 'You ran five tests. Decide what the results mean.',
        config: {
            graded: true,
            questions: [
                { id: 'q1', prompt: '4 of 5 testers could not find the order button. You…', options: [{ id: 'a', label: 'Fix the button first and retest' }, { id: 'b', label: 'Ignore it; one person found it' }, { id: 'c', label: 'Add a new feature' }] },
                { id: 'q2', prompt: 'One tester disliked the colour. Priority?', options: [{ id: 'a', label: 'Fix it before anything else' }, { id: 'b', label: 'Note it; fix what blocks people first' }, { id: 'c', label: 'Rebuild the whole design' }] },
                { id: 'q3', prompt: 'During a test, the tester asks “What do I click?” You…', options: [{ id: 'a', label: 'Show them immediately' }, { id: 'b', label: 'Ask what they expect to happen and note it' }, { id: 'c', label: 'End the test' }] },
                { id: 'q4', prompt: 'The most useful test note is…', options: [{ id: 'a', label: '“They liked it”' }, { id: 'b', label: '“3 of 5 finished the order in under 2 minutes”' }, { id: 'c', label: '“It went well”' }] },
                { id: 'q5', prompt: 'After fixing the biggest issue you should…', options: [{ id: 'a', label: 'Test again with new people' }, { id: 'b', label: 'Launch nationwide' }, { id: 'c', label: 'Stop testing' }] },
                { id: 'q6', prompt: 'A tester says the price is too high but uses it every day for a week. That shows…', options: [{ id: 'a', label: 'No demand' }, { id: 'b', label: 'Real value; test the price next' }, { id: 'c', label: 'They are lying' }] },
            ],
        },
        answerKey: { correct: { q1: 'a', q2: 'b', q3: 'b', q4: 'b', q5: 'a', q6: 'b' } },
    },
    {
        key: 'e-w3-d4', pathway: 'enterprise', week: 8, day: 3, kind: 'evidence', bucket: 'evidence', reviewMode: 'ai', rubricKey: 'evidence', estMinutes: 60, xp: 200, tokens: 20,
        title: 'Test with three real users',
        story: 'Run your test plan with at least three people who have the problem. Watch what they do, note where they get stuck and what they finish.',
        config: form([
            file('notes', 'Your test notes or results table (photo or PDF, no names)', ['image', 'pdf'], { required: true }),
            line('top_issue', 'The issue most testers hit, and how you will fix it'),
        ], { checklist: [HONEST, NO_PII] }),
    },
    {
        key: 'e-w3-d7', pathway: 'enterprise', week: 8, day: 7, kind: 'boss', bucket: 'applied', reviewMode: 'human', rubricKey: 'showcase', estMinutes: 30, xp: 1500, tokens: 60, mandatory: true,
        title: 'Stage 2 finale: Prototype demo day',
        story: 'Demo your prototype, share what your user tests showed and the one big change you made because of them. Judges score it, and your Stage 2 certificate unlocks when you pass.',
        badge: { key: 'enterprise-stage2', label: 'Enterprise Stage 2 Complete' },
        config: form([
            video('demo', 'Prototype demo video (up to 2 minutes)', 120),
            area('findings', 'What your tests showed', 15, { maxWords: 150 }),
            area('revision', 'The big change you made, and why', 10, { maxWords: 120 }),
            line('reflection', 'Reflection: what would you build next if you had one more month?'),
        ], { checklist: [HONEST, NO_PII] }),
    },
]
