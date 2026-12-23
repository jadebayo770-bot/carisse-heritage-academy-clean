import { schoolConfig } from "@/config/school";

export const school = {
    ...schoolConfig,
    initials: schoolConfig.crestInitials,
};
export const mainNav = [
    { label: "Home", href: "/" },
    {
        label: "About Us",
        href: "/about",
        children: [
            { label: "Our Story", href: "/about#story", description: "Who we are and what we stand for" },
            { label: "Vision, Mission & Values", href: "/about#vision", description: "The principles that guide our community" },
            { label: "Educational Philosophy", href: "/about#philosophy", description: "How we think about learning" },
            { label: "Leadership", href: "/about#leadership", description: "The offices that guide the school" },
            { label: "School History", href: "/about#history", description: "Our story, to be told with the school" },
        ],
    },
    {
        label: "Academics",
        href: "/academics",
        children: [
            { label: "Academic Overview", href: "/academics#overview", description: "A connected journey from early years to senior school" },
            { label: "Creche", href: "/academics#creche", description: "A gentle first beginning" },
            { label: "Early Years", href: "/academics#early-years", description: "Curiosity takes root" },
            { label: "Primary Education", href: "/academics#primary", description: "Strong foundations for curious minds" },
            { label: "Secondary", href: "/academics#junior-secondary", description: "Broad study and growing independence" },
            { label: "Secondary", href: "/academics#secondary", description: "Knowledge with direction" },
            { label: "Teaching & Assessment", href: "/academics#teaching", description: "How teaching, learning and review work together" },
            { label: "Academic Calendar", href: "/academics#calendar", description: "Term structure and key dates" },
        ],
    },
    {
        label: "Admissions",
        href: "/admissions",
        children: [
            { label: "Admissions Overview", href: "/admissions#overview", description: "Starting the conversation" },
            { label: "How to Apply", href: "/admissions#process", description: "A simple, indicative process" },
            { label: "Admissions Enquiry", href: "/admissions#enquiry", description: "Tell us about your child" },
            { label: "Frequently Asked Questions", href: "/admissions#faqs", description: "Clear answers before you ask" },
            { label: "Contact Admissions", href: "/admissions#contact", description: "Speak with the Admissions Office" },
        ],
    },
    { label: "Student Life", href: "/student-life" },
    { label: "News & Events", href: "/news" },
    { label: "Contact", href: "/contact" },
];
export const classOptions = ["Creche", "Early Years", "Primary", "Secondary", "Not sure yet"];
export const academicLevels = [
  {
    slug: "creche", name: "Creche", shortName: "Creche", stage: "A gentle first beginning",
    homeDescription: "A caring, secure introduction to early learning, relationships and discovery.",
    intro: "Carisse's Creche welcomes our youngest learners into a safe, nurturing environment where early relationships, sensory exploration and gentle routines help children feel secure and ready to discover.",
    image: "/images/academic-early-years.jpg", imageAlt: "Young children exploring learning materials with a caring educator.",
    focus: ["Warm, responsive care and secure relationships", "Sensory play and guided exploration", "Early communication and social interaction", "Age-appropriate routines and growing independence"],
    approach: "Children are supported through attentive care, purposeful play and close partnership with families. Confirm current age eligibility and class availability with Admissions."
  },
  {
    slug: "early-years", name: "Early Years", shortName: "Early Years", stage: "Curiosity takes root",
    homeDescription: "A purposeful early-years foundation that builds confidence, communication and a love of learning.",
    intro: "Carisse's Early Years programme is structured around the Early Years Foundation Stage principles for children from 2 to 5 years. The school describes its approach through the unique child, positive relationships, enabling environments, and learning and development.",
    image: "/images/academic-primary.jpg", imageAlt: "Children learning together in a bright early-years classroom.",
    focus: ["Play Pen (2 years)", "Preparatory (3 years)", "Nursery (4 years)", "Reception (5 years)"],
    approach: "Learning is supported by positive relationships, an enabling environment and activities suited to each child's stage of development."
  },
  {
    slug: "primary", name: "Primary", shortName: "Primary", stage: "Strong foundations",
    homeDescription: "A rich foundation in reading, writing, mathematics and the wider skills children need to thrive.",
    intro: "Carisse's Primary section develops fundamental skills in reading, writing and mathematics, alongside personal development and a foundation for the transition to secondary education. The school lists Year 1 to Year 5 and describes an overlapping approach to learning content.",
    image: "/images/academic-junior.jpg", imageAlt: "Primary pupils collaborating on a classroom learning activity.",
    focus: ["Reading and written communication", "Mathematics and problem-solving", "Core knowledge and wider learning", "Personal development and readiness for secondary school"],
    approach: "The school describes an overlapping system in which learners engage with content beyond their current class level. Confirm the current class structure directly with the school."
  },
  {
    slug: "secondary", name: "Secondary", shortName: "Secondary", stage: "Knowledge with direction",
    homeDescription: "A broad secondary journey combining Nigerian requirements with international learning opportunities.",
    intro: "Carisse's Secondary section describes a programme built around Nigerian requirements, including WASSCE and NECO, enriched by international curriculum opportunities such as IGCSE. The school also references preparation for IELTS and SAT and learning across Science, Business and Arts pathways.",
    image: "/images/academic-senior.jpg", imageAlt: "Secondary students working together on an academic project.",
    focus: ["Lower Secondary: Years 7, 8 and 9", "Senior School: Years 10, 11 and 12", "Science, Business and Arts subject pathways", "Preparation for relevant national and international assessments"],
    approach: "Subject pathways and examination preparation are designed to support students' next steps. Families should confirm current subject availability and examination arrangements with the school."
  }
];
export const academicNote = "Programme descriptions are based on information published by Carisse Heritage Academy. Confirm current class availability, subject combinations and admission requirements directly with the school.";
export const features = [
    {
        icon: "book",
        title: "Academic Development",
        description: "A sequenced learning journey that builds knowledge, thinking skills and a habit of inquiry from the early years upward.",
    },
    {
        icon: "compass",
        title: "Character Formation",
        description: "Discipline, integrity, respect and responsibility are woven into daily school life, not treated as an add-on.",
    },
    {
        icon: "users",
        title: "Qualified Educators",
        description: "Teachers are chosen for subject knowledge, care for young people and a commitment to growing their practice.",
    },
    {
        icon: "cpu",
        title: "Technology & Innovation",
        description: "Digital tools are used purposefully to support learning, research and creative problem-solving.",
    },
    {
        icon: "spark",
        title: "Student Development",
        description: "Opportunities beyond the classroom help students discover interests, lead teams and serve others.",
    },
    {
        icon: "shield",
        title: "Supportive Environment",
        description: "A structured, welcoming community where each child is known, encouraged and challenged appropriately.",
    },
];
export const lifeAreas = [
    {
        id: "classroom",
        title: "Classroom Learning",
        kicker: "Curiosity in action",
        description: "Lessons are purposeful and participatory. Students are encouraged to ask questions, explain their thinking and take pride in work done well.",
        image: "/images/life-classroom.jpg",
        imageAlt: "Secondary students raise their hands during a lively lesson in a bright classroom.",
    },
    {
        id: "sports",
        title: "Sports & Recreation",
        kicker: "Health, teamwork, resilience",
        description: "Physical activity is part of a balanced education. Sport and recreation build fitness, teamwork, discipline and the resilience to keep going.",
        image: "/images/life-sports.jpg",
        imageAlt: "Students playing football on a green school field in warm evening light.",
    },
    {
        id: "creative",
        title: "Creative Activities",
        kicker: "Imagination made visible",
        description: "Art, music, drama and design give students room to experiment, express themselves and see things from new angles.",
        image: "/images/life-arts.jpg",
        imageAlt: "A student paints at an easel in a bright art studio while another plays guitar.",
    },
    {
        id: "events",
        title: "School Events",
        kicker: "Moments that bring us together",
        description: "Assemblies, celebrations, showcases and service projects create rhythm and belonging across the school community.",
        image: "/images/life-events.jpg",
        imageAlt: "Students celebrate together on a warmly lit stage during a school event.",
    },
    {
        id: "development",
        title: "Student Development",
        kicker: "Confidence to contribute",
        description: "Debate, leadership, mentoring and service help students find their voice and understand that leadership begins with responsibility.",
        image: "/images/life-leadership.jpg",
        imageAlt: "A student speaks from a podium during a school debate while peers listen.",
    },
];
export const coCurricular = [
    {
        title: "Clubs & Societies",
        icon: "users",
        text: "A growing range of student-led clubs gives learners space to pursue shared interests, from debate and reading to science and creative arts. Current club offerings will be published once confirmed.",
    },
    {
        title: "Service & Leadership",
        icon: "compass",
        text: "Students are invited to serve, represent their peers and take responsibility for small but meaningful projects within the school and wider community.",
    },
    {
        title: "Wellbeing & Belonging",
        icon: "shield",
        text: "A pastoral approach helps students feel known and supported. Form teachers, year teams and school leaders work together to guide each child.",
    },
];
export const values = [
    { name: "Excellence", text: "Giving our best to what matters, and helping others to do the same." },
    { name: "Integrity", text: "Speaking honestly, acting fairly and keeping our word." },
    { name: "Character", text: "Choosing what is right, even when it is not easy." },
    { name: "Curiosity", text: "Asking good questions and approaching learning with an open mind." },
    { name: "Service", text: "Using our abilities to lift others and improve our community." },
    { name: "Community", text: "Belonging to one another, and making space for every voice." },
];
export const philosophyPillars = [
    {
        number: "01",
        title: "Knowledge with purpose",
        text: "We want students to understand what they learn, not simply recall it. Powerful knowledge becomes meaningful when learners can connect it to real questions and real life.",
    },
    {
        number: "02",
        title: "Character in action",
        text: "Values are learned by practice. Through expectations, relationships and service, students discover that discipline and kindness are strengths, not restrictions.",
    },
    {
        number: "03",
        title: "Learning that belongs to the learner",
        text: "Good teaching builds independence. Students are gradually given more ownership of their work, their choices and their growth.",
    },
];
export const leadership = [
    {
        role: "Principal",
        office: "Office of the Principal",
        monogram: "P",
        summary: "The Principal leads academic standards, staff development and the daily life of the school. Official name, portrait and biography will be published once confirmed.",
    },
    {
        role: "Proprietor",
        office: "Proprietor's Office",
        monogram: "C",
        summary: "The Proprietor safeguards the school's founding purpose and long-term direction. Official name, portrait and biography will be published once confirmed.",
    },
    {
        role: "Academic Leadership",
        office: "Teaching & Learning",
        monogram: "A",
        summary: "The academic leadership team coordinates curriculum, teaching quality and student progress. Official names and profiles will be published once confirmed.",
    },
];
export const historyMilestones = [
    {
        phase: "Foundations",
        text: "The school's founding year and founding story will be added here once confirmed by the school.",
    },
    {
        phase: "Growth",
        text: "Key milestones in the development of the school will be recorded here, with dates supplied by the school.",
    },
    {
        phase: "Today",
        text: "A current snapshot of the school community, including verified enrolment and staffing figures, will be added here.",
    },
    {
        phase: "Tomorrow",
        text: "The school's next chapter, as set out in its strategic plans, will be shared here when available.",
    },
];
export const newsIntro = "The stories below are sample content, written to show how school news will be presented. Replace them with official news and dates before launch.";
export const news = [
    {
        slug: "a-new-term-of-curiosity",
        category: "School News",
        date: "2026-12-12",
        dateLabel: "12 December 2026",
        readTime: "3 min read",
        title: "A new term of curiosity: inside our classrooms",
        excerpt: "Sample article. A look at how thoughtful teaching, good questions and steady routines can shape a positive start to the term.",
        image: "/images/life-classroom.jpg",
        imageAlt: "Students raising their hands in a bright, modern classroom.",
        body: [
            "This is a sample news article. It shows how a school story will appear on the website and can be replaced with an official update from Carisse Heritage Academy.",
            "Strong classrooms are built on clear routines and genuine relationships. Teachers plan purposeful lessons, check that every learner understands, and create space for pupils to ask questions and explain their thinking.",
            "At the start of a new term, simple habits matter: arriving ready to learn, preparing the right materials, and approaching each subject with an open mind. Families can support these habits by asking their child what they learned and what questions they still have.",
            "The school will publish verified news, event reports and announcements through this section once the website content is finalised.",
        ],
    },
    {
        slug: "in-the-science-lab",
        category: "Innovation",
        date: "2026-12-05",
        dateLabel: "5 December 2026",
        readTime: "2 min read",
        title: "In the science lab: where questions become discoveries",
        excerpt: "Sample article. Why practical work helps students connect ideas, test explanations and learn to think like scientists.",
        image: "/images/academic-junior.jpg",
        imageAlt: "Students in safety goggles conducting an experiment in a school laboratory.",
        body: [
            "This is a sample news article. It demonstrates the layout for stories about teaching, innovation and academic life at the school.",
            "Practical work gives abstract ideas something concrete to stand on. When students measure, observe and test for themselves, they learn that science is not simply a set of facts to remember, but a disciplined way of asking and answering questions.",
            "Teachers guide the process carefully: setting clear purposes, modelling safe practice, and helping students make sense of what they observe. The goal is not only a successful experiment, but a clearer understanding of why it worked.",
            "Official stories about the school's academic programme will replace this sample content.",
        ],
    },
    {
        slug: "voices-that-lead",
        category: "Student Voice",
        date: "2026-11-27",
        dateLabel: "27 November 2026",
        readTime: "3 min read",
        title: "Voices that lead: the confidence to contribute",
        excerpt: "Sample article. How debate, public speaking and service help young people find their voice and use it well.",
        image: "/images/life-leadership.jpg",
        imageAlt: "A student speaking at a wooden podium during a school debate.",
        body: [
            "This is a sample news article. It is a placeholder for a future story about student leadership and voice at Carisse Heritage Academy.",
            "Confidence is not something students either have or lack. It grows through practice: speaking in front of peers, preparing an argument, listening carefully to an opposing view and trying again after a difficult moment.",
            "Debate and public speaking teach more than eloquence. They ask students to research responsibly, structure their thinking and disagree with respect. These are habits that serve young people well beyond the classroom.",
            "Verified profiles of student activities and achievements will be added here by the school.",
        ],
    },
    {
        slug: "music-art-and-the-whole-child",
        category: "Creative Arts",
        date: "2026-11-18",
        dateLabel: "18 November 2026",
        readTime: "2 min read",
        title: "Music, art and the whole child",
        excerpt: "Sample article. Creativity is not an extra. It is part of how students make sense of themselves and the world.",
        image: "/images/life-arts.jpg",
        imageAlt: "A student painting at an easel in a bright arts studio.",
        body: [
            "This is a sample article. It shows how stories from the arts and co-curricular programme will be shared on the website.",
            "The creative arts invite students to notice more, take healthy risks and persist through uncertainty. A painting, a piece of music or a performance is rarely right on the first attempt, and that is part of the learning.",
            "Creative subjects also build transferable habits: planning, refinement, feedback and the courage to share work with an audience. These habits strengthen learning across the curriculum.",
            "Official news from the creative arts programme will replace this sample story.",
        ],
    },
];
export const sampleEvents = [
    {
        month: "Jan",
        day: "16",
        year: "2027",
        dateISO: "2027-01-16",
        tag: "Community",
        title: "Open conversation with school leadership",
        time: "10:00",
        location: "School campus, Gwagwalada",
        description: "Sample event. A prospective-parent session with the school leadership team. Format and timings to be confirmed.",
    },
    {
        month: "Jan",
        day: "23",
        year: "2027",
        dateISO: "2027-01-23",
        tag: "Sport",
        title: "Sports and wellbeing morning",
        time: "09:00",
        location: "School sports field",
        description: "Sample event. A morning of movement, teamwork and conversation about student wellbeing. Details to be confirmed.",
    },
    {
        month: "Feb",
        day: "06",
        year: "2027",
        dateISO: "2027-02-06",
        tag: "Creative Arts",
        title: "Creative arts showcase",
        time: "11:00",
        location: "School hall",
        description: "Sample event. A celebration of student work in art, music and drama. Programme to be confirmed.",
    },
    {
        month: "Feb",
        day: "22",
        year: "2027",
        dateISO: "2027-02-22",
        tag: "Learning",
        title: "Reading and culture week",
        time: "All week",
        location: "Schoolwide",
        description: "Sample event. A week of reading, storytelling and cultural exchange across the school. Activities to be confirmed.",
    },
];
export const testimonials = [
    {
        quote: "Placeholder testimonial. Replace this text with a real parent's experience of the school. Keep it specific, warm and in the parent's own words.",
        attribution: "Parent, Primary School",
        note: "Template placeholder",
    },
    {
        quote: "Placeholder testimonial. Use this space for a story about how a child has grown in confidence, character or academic habits at the school.",
        attribution: "Parent, Secondary",
        note: "Template placeholder",
    },
    {
        quote: "Placeholder testimonial. A short, honest quotation from a current parent works best here. Obtain consent before publishing.",
        attribution: "Parent, Early Years",
        note: "Template placeholder",
    },
];
export const testimonialsNote = "These cards are editable placeholders. They are not real parent testimonials and should be replaced with consented quotations only.";
export const admissionsSteps = [
    {
        number: "01",
        title: "Make an enquiry",
        text: "Share a few details about your child and what you would like to know. This is an enquiry, not a formal application.",
    },
    {
        number: "02",
        title: "Have a conversation",
        text: "The Admissions Office will respond to discuss your child, answer your questions and explain the school's current arrangements.",
    },
    {
        number: "03",
        title: "Complete the official process",
        text: "If you wish to proceed, the school will share its official application requirements, forms and any applicable fees.",
    },
];
export const admissionsInfo = [
    {
        title: "Enquiry or application?",
        text: "The form on this website is an admissions enquiry. It does not create an application or reserve a place. An application begins only when the school issues its official form.",
    },
    {
        title: "Entry requirements",
        text: "Official entry requirements are confirmed by the Admissions Office. They are not published on this website at this stage.",
    },
    {
        title: "Dates & deadlines",
        text: "Application windows and deadlines are set by the school. They will be published here once confirmed. Please do not rely on unverified dates.",
    },
    {
        title: "Fees & payments",
        text: "Fee schedules and payment arrangements are provided by the school. No payment is collected through this website.",
    },
];
export const admissionsFaqs = [
    {
        question: "Is submitting the enquiry form an application?",
        answer: "No. The form collects an enquiry so the Admissions Office can contact you. It is not an official application and does not reserve a place for your child. The school will explain the formal application process when it responds.",
    },
    {
        question: "Which classes can we enquire about?",
        answer: "You can enquire about Creche, Early Years, Primary and Secondary. Please contact the school to confirm the current class options for your child's age group.",
    },
    {
        question: "What documents will we need?",
        answer: "The school's official entry requirements and document list are confirmed by the Admissions Office. They are not published on this website yet, so please wait for guidance from the school before sending personal documents.",
    },
    {
        question: "Are application deadlines available?",
        answer: "Not at this stage. Any application windows or deadlines will be published here once the school confirms them. The sample events on this website are not official admissions dates.",
    },
    {
        question: "Can we visit the school?",
        answer: "Visits may be arranged through the Admissions Office, subject to the school's calendar and availability. Submit an enquiry and mention that you would like to visit.",
    },
    {
        question: "How will my enquiry information be used?",
        answer: "This is a front-end demonstration with no server. Details you submit through the form are saved only in your browser's local storage and are not sent to the school or shared with anyone. Clearing your browser data removes them.",
    },
];
export const teachingPillars = [
    {
        number: "01",
        title: "Clear foundations",
        text: "Well-planned lessons make the purpose of learning clear. Teachers explain concepts precisely, use examples well and check understanding before moving on.",
    },
    {
        number: "02",
        title: "Active participation",
        text: "Students learn best when they think, speak, write, make and solve. Classrooms are designed to involve every learner, not only the quickest to answer.",
    },
    {
        number: "03",
        title: "Feedback that moves learning forward",
        text: "Assessment is used to identify what is understood and what needs attention next. Feedback is specific, timely and acted upon.",
    },
];
export const assessmentItems = [
    {
        title: "Ongoing classroom assessment",
        text: "Teachers use questioning, observation, classwork and short checks to understand progress day by day and adjust teaching accordingly.",
    },
    {
        title: "Periodic reviews",
        text: "More formal assessments at set points in the year give students experience of working independently and provide a broader picture of progress.",
    },
    {
        title: "Reporting to families",
        text: "Reports and parent conversations help families understand their child's strengths, areas for development and next steps. Formats and schedules will be confirmed by the school.",
    },
];
export const calendarStructure = [
    {
        term: "First Term",
        focus: "Settling in, establishing routines and establishing the year's learning",
        dates: "Dates to be confirmed",
        note: "Sample structure",
    },
    {
        term: "Second Term",
        focus: "Building depth, wider participation and mid-year review",
        dates: "Dates to be confirmed",
        note: "Sample structure",
    },
    {
        term: "Third Term",
        focus: "Consolidation, end-of-year assessment and transition",
        dates: "Dates to be confirmed",
        note: "Sample structure",
    },
];
export const calendarNote = "The three-term structure shown here is a sample for layout only. Official term dates, holidays, examination periods and events will be published by the school.";
export const curriculumFramework = [
    {
        stage: "Early Years",
        areas: "Communication and language; early literacy; early numeracy; personal, social and emotional development; creative and physical development.",
    },
    {
        stage: "Primary Education",
        areas: "English and literacy; mathematics; science; social studies and the wider world; creative arts; physical education; personal development.",
    },
    {
        stage: "Secondary",
        areas: "Languages; mathematics; integrated science; social studies and humanities; pre-vocational and practical subjects; creative arts; physical education; personal development.",
    },
    {
        stage: "Senior Secondary",
        areas: "A more specialised subject pathway, with academic mentoring, examination preparation and guidance for life beyond school.",
    },
];
