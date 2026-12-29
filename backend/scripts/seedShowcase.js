const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const bcrypt = require('bcryptjs');
const { prisma } = require('../src/config/db');
const demoCoursesData = require('./demoCoursesData.json');

const VIDEO_SAMPLES = [
  'https://www.youtube.com/watch?v=rfscVS0vtbw',
  'https://www.youtube.com/watch?v=NWONeJKn6kc',
  'https://www.youtube.com/watch?v=SqcY0GlETPk',
  'https://www.youtube.com/watch?v=TlB_eWDSMt4',
  'https://www.youtube.com/watch?v=UB1O30fR-EE',
];

const EXTRA_COURSES = [
  {
    id: 'course_webdev_react_js',
    title: 'JavaScript & React.js Complete Masterclass',
    description: 'Master modern ES6+ JavaScript, React components, hooks, state management, and SPAs with Shah Rukh Khan.',
    category: 'Web Development',
    level: 'All Levels',
    status: 'approved',
    price: 0,
    rating: 4.98,
    duration: '6.0 Hours',
    celebrityTeacher: 'Shah Rukh Khan',
    thumbnail: 'https://images.unsplash.com/photo-1633356122544-f134324a6cee?w=800&q=80',
    outcomes: [
      'Master ES6+ scoping, closures, arrow functions, and Promises',
      'Build fast UIs with JSX and React Virtual DOM reconciliation',
      'Manage reactive state with useState, useEffect, and Context',
      'Architect Single Page Applications with client routing',
    ],
    lessons: [
      {
        id: 'lesson_js_1',
        title: 'Modern JavaScript (ES6+) Core Fundamentals',
        order: 1,
        content: 'JavaScript executes inside the V8 engine with let/const scoping, arrow functions, closures, Promises, and async/await powered by the single-threaded event loop.',
        videoUrl: 'https://www.youtube.com/watch?v=NCwa_xi0Uuc',
      },
      {
        id: 'lesson_react_2',
        title: 'React Fundamentals, JSX & Virtual DOM',
        order: 2,
        content: 'React builds modular UIs using JSX and an in-memory Virtual DOM. Reconciliation diffs trees when state changes to update only modified real DOM nodes.',
        videoUrl: 'https://www.youtube.com/watch?v=Ke90Tje7VS0',
      },
      {
        id: 'lesson_hooks_3',
        title: 'React Hooks, State & Context Management',
        order: 3,
        content: 'Hooks like useState and useEffect let functional components manage local state and lifecycle side effects cleanly alongside useContext.',
        videoUrl: 'https://www.youtube.com/watch?v=O6P86uwfdR0',
      },
      {
        id: 'lesson_spa_4',
        title: 'Single Page Applications & Client Routing',
        order: 4,
        content: 'SPAs dynamically rewrite the active view using client routing libraries like React Router without full page reloads.',
        videoUrl: 'https://www.youtube.com/watch?v=SqcY0GlETPk',
      },
    ],
  },
  {
    id: 'course_webdev_fullstack_node',
    title: 'HTML5, CSS3 & Node.js Backend Engine',
    description: 'Build full-stack web apps with semantic HTML5, CSS Grid, and scalable Node.js + Express REST APIs with Salman Khan.',
    category: 'Full-Stack Web',
    level: 'Beginner to Advanced',
    status: 'approved',
    price: 0,
    rating: 4.96,
    duration: '5.5 Hours',
    celebrityTeacher: 'Salman Khan',
    thumbnail: 'https://images.unsplash.com/photo-1627398242454-45a1465c2479?w=800&q=80',
    outcomes: [
      'Structure accessible web pages with semantic HTML5 elements',
      'Design responsive layouts using Flexbox and CSS Grid',
      'Understand Node.js V8 and libuv non-blocking event loop',
      'Build RESTful APIs with Express middleware and PostgreSQL',
    ],
    lessons: [
      {
        id: 'lesson_html_1',
        title: 'Semantic HTML5 Architecture & Accessibility',
        order: 1,
        content: 'Semantic HTML5 tags like header, nav, main, section, article, and footer replace generic div soup for stronger SEO and screen-reader accessibility.',
        videoUrl: 'https://www.youtube.com/watch?v=UB1O30fR-EE',
      },
      {
        id: 'lesson_css_2',
        title: 'Modern CSS3 Styling, Flexbox & Responsive Grid',
        order: 2,
        content: 'Flexbox arranges items along one axis (row or column), while CSS Grid provides two-dimensional layout control over rows and columns simultaneously.',
        videoUrl: 'https://www.youtube.com/watch?v=rg7Fvvl3taU',
      },
      {
        id: 'lesson_node_3',
        title: 'Node.js Event-Driven Architecture & Runtime',
        order: 3,
        content: 'Node.js pairs Google Chrome V8 with libuv for asynchronous, non-blocking event-driven I/O handling thousands of concurrent connections on a single thread.',
        videoUrl: 'https://www.youtube.com/watch?v=TlB_eWDSMt4',
      },
      {
        id: 'lesson_express_4',
        title: 'Express.js REST APIs & Full-Stack Integration',
        order: 4,
        content: 'Express organizes backend web services through sequential middleware pipelines and RESTful route controllers connected to PostgreSQL via Prisma.',
        videoUrl: 'https://www.youtube.com/watch?v=gnsO8-xJ8rs',
      },
    ],
  },
];

async function main() {
  const adminHash = await bcrypt.hash('Admin@123', 10);
  const instructorHash = await bcrypt.hash('Instructor@123', 10);
  const studentHash = await bcrypt.hash('Student@123', 10);

  const admin = await prisma.user.upsert({
    where: { email: 'admin@lms.com' },
    update: { name: 'LMS Admin', role: 'admin', status: 'approved', password: adminHash },
    create: { name: 'LMS Admin', email: 'admin@lms.com', role: 'admin', status: 'approved', password: adminHash },
  });

  const instructor = await prisma.user.upsert({
    where: { email: 'instructor@lms.com' },
    update: { name: 'Lead Instructor', role: 'instructor', status: 'approved', password: instructorHash },
    create: { name: 'Lead Instructor', email: 'instructor@lms.com', role: 'instructor', status: 'approved', password: instructorHash },
  });

  const student = await prisma.user.upsert({
    where: { email: 'student@lms.com' },
    update: { name: 'Demo Student', role: 'user', status: 'approved', password: studentHash },
    create: { name: 'Demo Student', email: 'student@lms.com', role: 'user', status: 'approved', password: studentHash },
  });

  const teachersByCourse = {
    demo_course_python_101: 'Richard Feynman',
    demo_course_ml_201: 'Ada Lovelace',
    demo_course_web_301: 'Shah Rukh Khan',
  };

  const thumbnailsByCourse = {
    demo_course_python_101: 'https://images.unsplash.com/photo-1526379095098-d400fd0bf935?w=800&q=80',
    demo_course_ml_201: 'https://images.unsplash.com/photo-1555949963-ff9fe0c870eb?w=800&q=80',
    demo_course_web_301: 'https://images.unsplash.com/photo-1547658719-da2b51169166?w=800&q=80',
  };

  const allCourses = [
    ...demoCoursesData.map((c) => ({
      ...c,
      celebrityTeacher: teachersByCourse[c.id] || 'AI Tutor',
      thumbnail: thumbnailsByCourse[c.id] || thumbnailsByCourse.demo_course_python_101,
      lessons: c.lessons.map((l, idx) => ({
        ...l,
        videoUrl: l.videoUrl || VIDEO_SAMPLES[idx % VIDEO_SAMPLES.length],
      })),
    })),
    ...EXTRA_COURSES,
  ];

  const categories = [...new Set(allCourses.map((c) => c.category))];
  const categoryMap = {};
  for (const catName of categories) {
    const cat = await prisma.category.upsert({
      where: { name: catName },
      update: {},
      create: { name: catName, description: `${catName} courses` },
    });
    categoryMap[catName] = cat.id;
  }

  for (const c of allCourses) {
    await prisma.course.upsert({
      where: { id: c.id },
      update: {
        title: c.title,
        description: c.description,
        category: c.category,
        categoryId: categoryMap[c.category],
        level: c.level,
        status: 'approved',
        price: c.price || 0,
        rating: c.rating || 4.8,
        duration: c.duration || '2 Hours',
        outcomes: c.outcomes || [],
        thumbnail: c.thumbnail,
        celebrityTeacher: c.celebrityTeacher,
        instructorId: instructor.id,
        isDeleted: false,
      },
      create: {
        id: c.id,
        title: c.title,
        description: c.description,
        category: c.category,
        categoryId: categoryMap[c.category],
        level: c.level,
        status: 'approved',
        price: c.price || 0,
        rating: c.rating || 4.8,
        duration: c.duration || '2 Hours',
        outcomes: c.outcomes || [],
        thumbnail: c.thumbnail,
        celebrityTeacher: c.celebrityTeacher,
        instructorId: instructor.id,
      },
    });

    for (const l of c.lessons) {
      await prisma.lesson.upsert({
        where: { id: l.id },
        update: {
          title: l.title,
          content: l.content,
          order: l.order,
          videoUrl: l.videoUrl,
          courseId: c.id,
        },
        create: {
          id: l.id,
          title: l.title,
          content: l.content,
          order: l.order,
          videoUrl: l.videoUrl,
          courseId: c.id,
        },
      });
    }

    await prisma.enrollment.upsert({
      where: { userId_courseId: { userId: student.id, courseId: c.id } },
      update: { status: 'active', mentor: c.celebrityTeacher },
      create: { userId: student.id, courseId: c.id, status: 'active', mentor: c.celebrityTeacher },
    });
  }

  console.log('Seeded accounts:', {
    admin: admin.email,
    instructor: instructor.email,
    student: student.email,
  });
  console.log('Seeded courses count:', allCourses.length);
  await prisma.$disconnect();
}

main().catch((err) => {
  console.error('Seed error:', err);
  process.exit(1);
});
