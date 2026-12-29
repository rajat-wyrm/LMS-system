import { Link } from "react-router-dom";
import { useState, useEffect } from "react";
import { Award, BookOpen, Loader2, Layers, CheckCircle2, ArrowRight } from "lucide-react";
import { CourseCard } from "@/components/common/CourseCard";
import { useAuth } from "@/store/AuthContext";
import { courseApi, type CourseData } from "@/api/course.api";
import { COURSE_PLACEHOLDER, getCourseImageUrl } from "@/utils/courseImage";

interface DashboardCourseItem extends CourseData {
  progress?: number;
  completedLessons?: unknown[];
  certificateApproved?: boolean;
}

interface EnrollmentResponseItem {
  courseId: string;
  progress?: number;
  completedLessons?: unknown[];
  certificateApproved?: boolean;
  course: CourseData & { lessons?: unknown[] };
}

const Dashboard = () => {
  const { user } = useAuth();

  const [inProgress, setInProgress] = useState<DashboardCourseItem[]>([]);
  const [recommended, setRecommended] = useState<CourseData[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [enrollRes, coursesRes] = await Promise.all([
          courseApi.getMyEnrollments().catch(() => ({ data: { data: [] } })),
          courseApi.getAllCourses().catch(() => ({ data: { data: [] } }))
        ]);
        
        const enrollments: EnrollmentResponseItem[] = enrollRes.data.data;
        const allCourses: Array<CourseData & { lessons?: unknown[]; _count?: { enrollments?: number }; instructor?: { name?: string } | string }> = coursesRes.data.data;
        
        const enrolledCourseIds = new Set(enrollments.map((e) => e.courseId));
        
        setInProgress(enrollments.map((e) => ({
          ...e.course,
          progress: e.progress || 0,
          lessons: Array.isArray(e.course.lessons) ? e.course.lessons.length : (e.course.lessons || 0),
          completedLessons: e.completedLessons || [],
          certificateApproved: e.certificateApproved,
          thumbnail: getCourseImageUrl(e.course.thumbnail)
        })));
        

        const unEnrolled = allCourses
          .filter((c) => !enrolledCourseIds.has(c.id))
          .map((c) => ({
            ...c,
            thumbnail: getCourseImageUrl(c.thumbnail),
            level: c.level,
            rating: c.rating,
            enrollments: c._count?.enrollments || 0,
            duration: c.duration,
            lessons: Array.isArray(c.lessons) ? c.lessons.length : (c.lessons || 0),
            instructor: typeof c.instructor === "object" ? (c.instructor?.name || "") : (c.instructor || ""),
          }));
          
        setRecommended(unEnrolled.slice(0, 6));
      } catch (err) {
        console.error(err);
      } finally {
        setIsLoading(false);
      }
    };
    
    if (user) {
      fetchData();
    }
  }, [user]);

  const stats = [
    { icon: BookOpen, label: "Courses Enrolled", val: inProgress.length, color: "text-primary" },
    { icon: CheckCircle2, label: "Completed Courses", val: inProgress.filter((course) => course.progress === 100).length, color: "text-secondary" },
    { icon: Award, label: "Certificates", val: inProgress.filter((course) => course.progress === 100 && course.certificateApproved).length, color: "text-primary" },
    { icon: Layers, label: "Lessons Completed", val: inProgress.reduce((total, course) => total + (course.completedLessons?.length || 0), 0), color: "text-secondary" },
  ];


  return (
    <div className="container py-10">
      <div className="flex items-center gap-4 mb-10">
        <div className="w-16 h-16 rounded-full border-2 border-primary bg-muted flex items-center justify-center overflow-hidden">
          {user?.name ? (
            <span className="text-2xl font-bold text-primary">{user.name.charAt(0).toUpperCase()}</span>
          ) : (
            <img src={"https://images.unsplash.com/photo-1633332755192-727a05c4013d"} alt="Avatar" className="w-full h-full object-cover" />
          )}
        </div>
        <div>
          <p className="text-sm text-muted-foreground">Welcome back,</p>
          <h1 className="font-display font-bold text-2xl md:text-3xl">{user?.name || "Guest"} 👋</h1>
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-20">
          <Loader2 className="w-10 h-10 animate-spin text-primary" />
        </div>
      ) : (
        <>
          {/* Stats */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-12">
            {stats.map((s, i) => (
              <div key={i} className="glass-card p-5 animate-fade-in" style={{ animationDelay: `${i * 60}ms` }}>
                <s.icon className={`w-6 h-6 ${s.color} mb-3`} />
                <p className="font-display font-bold text-3xl">{s.val}</p>
                <p className="text-xs text-muted-foreground mt-1">{s.label}</p>
              </div>
            ))}
          </div>

      {/* In progress grid */}
      <section className="mb-14">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="font-display font-bold text-2xl">Continue Learning</h2>
            <p className="text-xs text-muted-foreground mt-0.5">Pick up right where you left off</p>
          </div>
          <Link to="/courses" className="text-xs font-semibold text-primary hover:underline flex items-center gap-1">
            Browse all courses <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {inProgress.length === 0 ? (
          <div className="glass-card p-8 text-center">
            <p className="text-sm text-muted-foreground mb-4">You haven&apos;t enrolled in any courses yet.</p>
            <Link to="/courses" className="btn-primary inline-flex items-center gap-2 text-xs px-4 py-2">
              Explore Courses <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {inProgress.map((c) => (
              <div key={c.id} className="course-card rounded-2xl overflow-hidden border border-border/60 bg-card/60 flex flex-col">
                <Link to={`/learn/${c.id}`} className="block aspect-video relative overflow-hidden bg-muted">
                  <img
                    src={c.thumbnail}
                    alt={c.title}
                    onError={(e) => {
                      e.currentTarget.src = COURSE_PLACEHOLDER;
                    }}
                    className="w-full h-full object-cover transition-transform duration-500 hover:scale-105"
                  />
                  {c.category && (
                    <span className="absolute top-3 left-3 text-[10px] font-semibold px-2.5 py-1 rounded-full bg-black/60 backdrop-blur border border-white/10 text-white">
                      {c.category}
                    </span>
                  )}
                </Link>
                <div className="p-5 flex-1 flex flex-col">
                  <Link to={`/learn/${c.id}`}>
                    <h4 className="font-display font-bold text-base mb-1.5 line-clamp-2 hover:text-primary transition-colors">
                      {c.title}
                    </h4>
                  </Link>
                  {c.celebrityTeacher && (
                    <p className="text-xs text-muted-foreground mb-4">
                      Mentor: {c.celebrityTeacher}
                    </p>
                  )}
                  <div className="mt-auto space-y-3">
                    <div>
                      <div className="flex justify-between text-xs text-muted-foreground mb-1.5">
                        <span>{c.progress}% complete</span>
                        <span>{c.lessons} lessons</span>
                      </div>
                      <div className="h-2 bg-muted rounded-full overflow-hidden">
                        <div className="h-full bg-gradient-to-r from-primary to-secondary transition-all duration-700" style={{ width: `${c.progress}%` }} />
                      </div>
                    </div>

                    <Link
                      to={`/learn/${c.id}`}
                      className="btn-outline-teal w-full py-2 text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5"
                    >
                      {c.progress > 0 ? "Continue Course" : "Start Learning"} <ArrowRight className="w-3.5 h-3.5" />
                    </Link>

                    {c.progress === 100 && (c.certificateApproved ? (
                      <Link to={`/certificate/${c.id}`} className="block w-full text-center py-2 text-xs font-semibold bg-primary/10 text-primary rounded-lg hover:bg-primary/20 transition-colors">
                        View Certificate
                      </Link>
                    ) : (
                      <div className="block w-full text-center py-2 text-xs font-medium bg-muted text-muted-foreground rounded-lg">
                        Certificate Pending Approval
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Recommended */}
      {recommended.length > 0 && (
        <section>
          <h2 className="font-display font-bold text-2xl mb-6">Recommended for You</h2>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {recommended.map((c, i) => <CourseCard key={c.id} course={c} index={i} />)}
          </div>
        </section>
      )}
        </>
      )}
    </div>
  );
};

export default Dashboard;

