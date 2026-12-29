import { useParams, Link, Navigate, useNavigate } from "react-router-dom";
import { useState, useEffect } from "react";
import {
  ArrowLeft, Star, Clock, BookOpen, Users, Award, CheckCircle2, PlayCircle,
  Heart, HeartOff, Loader2, CreditCard, PlusCircle, Edit3, Globe, History
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { courseApi, type CourseData } from "@/api/course.api";
import { wishlistApi } from "@/api/wishlist.api";
import { useAuth } from "@/store/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { getCourseImageUrl } from "@/utils/courseImage";

const tabs = ["About", "Outcomes", "Curriculum", "Instructors", "Timeline"] as const;
type Tab = typeof tabs[number];

interface CourseLessonSummary {
  id?: string;
  title?: string;
  content?: string;
}

interface CourseDetailItem extends CourseData {
  lessons?: CourseLessonSummary[];
  instructor?: string | { id?: string; name?: string; bio?: string };
  outcomes?: string[];
  originalPrice?: number;
  _count?: { enrollments?: number };
}

interface CourseTimelineEvent {
  id?: string;
  action?: string;
  details?: string;
  createdAt?: string;
}

// ---------------------------------------------------------------------------

const CourseDetails = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { isAuthenticated, user } = useAuth();
  const isInstructorOrAdmin = user?.role === "admin";
  const { toast } = useToast();

  const [course, setCourse] = useState<CourseDetailItem | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(false);
  const [tab, setTab] = useState<Tab>("About");

  // Enroll state
  const [isEnrolled, setIsEnrolled] = useState(false);
  const [enrollLoading, setEnrollLoading] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  
  // Wishlist state
  const [isWishlisted, setIsWishlisted] = useState(false);
  const [wishlistLoading, setWishlistLoading] = useState(false);

  // Timeline state
  const [timeline, setTimeline] = useState<CourseTimelineEvent[]>([]);
  const [timelineLoading, setTimelineLoading] = useState(false);

  // Fetch timeline when Timeline tab is open
  useEffect(() => {
    if (tab === "Timeline" && id && isAuthenticated) {
      setTimelineLoading(true);
      courseApi
        .getCourseTimeline(id)
        .then((res) => {
          setTimeline(res.data.data || []);
        })
        .catch(() => {
          toast({
            title: "Failed to load timeline",
            description: "Could not retrieve activity history for this course.",
            variant: "destructive",
          });
        })
        .finally(() => {
          setTimelineLoading(false);
        });
    }
  }, [tab, id, isAuthenticated]);

  // -------------------------------------------------------------------------
  // Fetch course
  // -------------------------------------------------------------------------
  useEffect(() => {
    const fetchCourse = async () => {
      try {
        const res = await courseApi.getCourseById(id!);
        setCourse(res.data.data);
      } catch (err) {
        setError(true);
      } finally {
        setIsLoading(false);
      }
    };

    if (id) fetchCourse();
  }, [id]);

  // -------------------------------------------------------------------------
  // Check enrollment & wishlist status once course + auth are ready
  // -------------------------------------------------------------------------
  useEffect(() => {
    if (!id) return;

    // Wishlist (backend)
    if (isAuthenticated) {
      wishlistApi
        .getWishlist()
        .then((res) => {
          const items: Array<{ id: string }> = res.data?.data || [];
          setIsWishlisted(items.some((c) => c.id === id));
        })
        .catch(() => setIsWishlisted(false));
    } else {
      setIsWishlisted(false);
    }

    // Enrollment (backend)
    if (isAuthenticated) {
      courseApi
        .getMyEnrollments()
        .then((res) => {
          const enrollments: Array<{ courseId: string }> = res.data.data || [];
          const enrollment = enrollments.find((e) => e.courseId === id);
          if (enrollment) {
            setIsEnrolled(true);
          }
        })
        .catch(() => {});
    }
  }, [id, isAuthenticated]);

  // -------------------------------------------------------------------------
  // Enroll handler
  // -------------------------------------------------------------------------
  const handleEnrollClick = () => {
    if (!isAuthenticated) {
      toast({
        title: "Login required",
        description: "Please log in to enroll in this course.",
        variant: "destructive",
      });
      navigate("/login");
      return;
    }

    if (isEnrolled) {
      navigate(`/learn/${id}`);
      return;
    }

    if (Number(course.price) > 0) {
      setCheckoutOpen(true);
    } else {
      handleEnroll();
    }
  };

  const handleEnroll = async () => {

    setEnrollLoading(true);
    try {
      await courseApi.enrollInCourse(id!);
      setIsEnrolled(true);
      toast({
        title: "Enrolled successfully! 🎉",
        description: "You are now enrolled. Head to your dashboard to start learning.",
      });
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { error?: string } } };
      const msg =
        apiErr?.response?.data?.error || "Failed to enroll. Please try again.";
      toast({ title: "Enrollment failed", description: msg, variant: "destructive" });
    } finally {
      setEnrollLoading(false);
    }
  };

  const handleUnenroll = async () => {
    try {
      setEnrollLoading(true);
      await courseApi.unenrollFromCourse(id!);
      toast({
        title: "Unenrolled",
        description: "You have been removed from this course.",
      });
      setIsEnrolled(false);
      navigate("/dashboard");
    } catch (err) {
      toast({
        title: "Action failed",
        description: "Could not unenroll from the course.",
        variant: "destructive",
      });
    } finally {
      setEnrollLoading(false);
    }
  };

  // -------------------------------------------------------------------------
  // Wishlist handler
  // -------------------------------------------------------------------------
  const handleWishlist = async () => {
    if (!isAuthenticated) {
      toast({
        title: "Login required",
        description: "Please log in to save courses to your wishlist.",
        variant: "destructive",
      });
      navigate("/login");
      return;
    }
    if (!id) return;

    setWishlistLoading(true);
    try {
      if (isWishlisted) {
        await wishlistApi.removeFromWishlist(id);
        setIsWishlisted(false);
        toast({ title: "Removed from Wishlist", description: "Course removed from your wishlist." });
      } else {
        await wishlistApi.addToWishlist(id);
        setIsWishlisted(true);
        toast({ title: "Added to Wishlist", description: "Course saved to your wishlist." });
      }
    } catch (err) {
      toast({
        title: "Wishlist error",
        description: "Could not update your wishlist. Please try again.",
        variant: "destructive",
      });
    } finally {
      setWishlistLoading(false);
    }
  };

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------
  if (isLoading)
    return (
      <div className="p-20 text-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto" />
      </div>
    );
  if (error || !course) return <Navigate to="/courses" replace />;

  return (
    <div>
      {/* Hero */}
      <div className="relative overflow-hidden border-b border-border">
        <div className="absolute inset-0">
          <img
            src={getCourseImageUrl(course.thumbnail)}
            alt=""
            onError={(e) => {
              e.currentTarget.src = getCourseImageUrl(undefined);
            }}
            className="w-full h-full object-cover opacity-20 blur-2xl"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-background/60 via-background/80 to-background" />
        </div>
        <div className="container relative py-10">
          <Link
            to="/courses"
            className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary mb-6"
          >
            <ArrowLeft className="w-4 h-4" /> Back to courses
          </Link>

          <div className="grid lg:grid-cols-[1fr_400px] gap-10 items-start">
            <div>
              <span className="inline-block text-xs font-mono px-2.5 py-1 rounded-md bg-secondary/20 text-secondary border border-secondary/40 mb-4">
                {course.category} · {course.level}
              </span>
              <h1 className="font-display font-bold text-3xl md:text-5xl mb-4">
                {course.title}
              </h1>
              <p className="text-lg text-muted-foreground mb-6">
                {course.description}
              </p>

              <div className="flex flex-wrap gap-4 text-sm">
                <span className="flex items-center gap-1.5">
                  <Star className="w-4 h-4 text-primary fill-primary" /> {course.rating} rating
                </span>
                <span className="flex items-center gap-1.5 text-muted-foreground">
                  <Users className="w-4 h-4" /> {course._count?.enrollments || 0} enrolled
                </span>
                <span className="flex items-center gap-1.5 text-muted-foreground">
                  <Clock className="w-4 h-4" /> {course.duration || 'Self-paced'}
                </span>
                <span className="flex items-center gap-1.5 text-muted-foreground">
                  <BookOpen className="w-4 h-4" /> {Array.isArray(course.lessons) ? course.lessons.length : course.lessons || 0} lessons
                </span>
              </div>
            </div>

            {/* ---- Enrollment Card ---- */}
            <div className="glass-card overflow-hidden lg:sticky lg:top-20">
              <div className="relative aspect-video">
                <img
                  src={getCourseImageUrl(course.thumbnail)}
                  alt={course.title}
                  onError={(e) => {
                    e.currentTarget.src = getCourseImageUrl(undefined);
                  }}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 flex items-center justify-center bg-background/30">
                  <PlayCircle className="w-16 h-16 text-primary drop-shadow-lg" />
                </div>
              </div>
              <div className="p-6">
                <p className="text-3xl font-display font-bold mb-4">
                  {Number(course.price) > 0 ? `$${Number(course.price).toFixed(2)}` : "Free"}
                  {Number(course.price) > 0 && (
                    <span className="text-sm text-muted-foreground line-through font-normal ml-2">
                      ${(Number(course.price) * 1.5).toFixed(2)}
                    </span>
                  )}
                  {!(Number(course.price) > 0) && (
                    <span className="text-sm text-muted-foreground line-through font-normal ml-2">
                      $49.99
                    </span>
                  )}
                </p>

                {/* Show enroll/wishlist only for students (role === 'user' or not logged in) */}
                {isInstructorOrAdmin ? (
                  <div className="rounded-lg border border-secondary/30 bg-secondary/10 px-4 py-3 text-sm text-secondary text-center mb-4">
                    {user?.role === "admin"
                      ? "You are an admin. Enroll options are for students only."
                      : "Admins cannot enroll in courses."}
                  </div>
                ) : (
                  <>
                    {/* Enroll Button */}
                    <button
                      id="enroll-btn"
                      className="btn-primary w-full mb-3 flex items-center justify-center gap-2 disabled:opacity-60"
                      onClick={handleEnrollClick}
                      disabled={enrollLoading}
                    >
                      {enrollLoading ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : isEnrolled ? (
                        <>
                          <PlayCircle className="w-4 h-4" /> Go to Course Player
                        </>
                      ) : (
                        "Enroll Now"
                      )}
                    </button>

                    {isEnrolled && (
                      <button
                        onClick={handleUnenroll}
                        disabled={enrollLoading}
                        className="w-full py-2 text-sm text-destructive hover:bg-destructive/10 rounded-lg transition-colors flex items-center justify-center gap-2 mb-3 border border-transparent hover:border-destructive/20"
                      >
                        Drop Course
                      </button>
                    )}

                    {/* Wishlist Button */}
                    <button
                      id="wishlist-btn"
                      className="btn-outline-teal w-full flex items-center justify-center gap-2 disabled:opacity-60"
                      onClick={handleWishlist}
                      disabled={wishlistLoading}
                    >
                      {wishlistLoading ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : isWishlisted ? (
                        <>
                          <HeartOff className="w-4 h-4" /> Remove from Wishlist
                        </>
                      ) : (
                        <>
                          <Heart className="w-4 h-4" /> Add to Wishlist
                        </>
                      )}
                    </button>

                    {/* Simulated Checkout Modal */}
                    <AlertDialog open={checkoutOpen} onOpenChange={setCheckoutOpen}>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle className="flex items-center gap-2">
                            <CreditCard className="w-5 h-5 text-primary" /> Confirm Purchase
                          </AlertDialogTitle>
                          <AlertDialogDescription>
                            You are about to purchase <strong>{course.title}</strong> for <strong>${course.price?.toFixed(2)}</strong>.
                            <br /><br />
                            (Note: This is a simulated checkout. No real payment will be processed.)
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancel</AlertDialogCancel>
                          <AlertDialogAction
                            onClick={() => {
                              setCheckoutOpen(false);
                              handleEnroll();
                            }}
                            className="btn-primary"
                          >
                            Pay ${course.price?.toFixed(2)} & Enroll
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </>
                )}

                <ul className="mt-6 space-y-2 text-sm text-muted-foreground">
                  <li className="flex items-center gap-2">
                    <Award className="w-4 h-4 text-secondary" /> Certificate of completion
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-secondary" /> Lifetime access
                  </li>
                  <li className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-secondary" /> Community support
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="container py-10">
        <div className="lg:max-w-3xl">
          <div className="flex gap-1 border-b border-border mb-8 overflow-x-auto">
            {tabs.filter(t => (isEnrolled || t !== "Instructors") && (isAuthenticated || t !== "Timeline")).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`px-5 py-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                  tab === t
                    ? "border-primary text-primary"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          <div className="animate-fade-in" key={tab}>
            {tab === "About" && (
              <div className="prose prose-invert max-w-none">
                <p className="text-muted-foreground leading-relaxed">{course.description}</p>
                <p className="text-muted-foreground leading-relaxed mt-4">
                  This course combines theory and practice — every module ends with a
                  hands-on project to cement your learning.
                </p>
              </div>
            )}
            {tab === "Outcomes" && (
              <ul className="grid md:grid-cols-2 gap-3">
                {(course.outcomes || []).map((o: string, i: number) => (
                  <li key={i} className="flex items-start gap-3 glass-card p-4">
                    <CheckCircle2 className="w-5 h-5 text-secondary flex-shrink-0 mt-0.5" />
                    <span className="text-sm">{o}</span>
                  </li>
                ))}
              </ul>
            )}
            {tab === "Curriculum" && (
              <div className="space-y-3">
                {(Array.isArray(course.lessons) ? course.lessons : []).map((lesson: CourseLessonSummary, i: number) => (
                  <div key={lesson.id || i} className="glass-card p-5 flex items-center gap-4">
                    <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                      <span className="text-sm font-bold text-primary">{i + 1}</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <h4 className="font-display font-semibold text-sm">{lesson.title}</h4>
                      {lesson.content && <p className="text-xs text-muted-foreground mt-1 line-clamp-1">{lesson.content}</p>}
                    </div>
                    <PlayCircle className="w-5 h-5 text-secondary shrink-0" />
                  </div>
                ))}
                {(!course.lessons || course.lessons.length === 0) && (
                  <p className="text-muted-foreground text-sm text-center py-8">No lessons available yet. Check back soon!</p>
                )}
              </div>
            )}
            {tab === "Instructors" && (
              <div className="grid md:grid-cols-2 gap-4">
                {course.instructor && (
                  <div className="glass-card p-5 flex items-center gap-4">
                    <img
                      src={`https://ui-avatars.com/api/?name=${encodeURIComponent(course.instructor?.name || 'Instructor')}&background=8B5CF6&color=fff&bold=true`}
                      alt={course.instructor?.name}
                      className="w-16 h-16 rounded-full object-cover border-2 border-secondary"
                    />
                    <div>
                      <h4 className="font-display font-semibold">{course.instructor?.name || 'Instructor unavailable'}</h4>
                      <p className="text-xs text-muted-foreground">Lead Instructor</p>
                    </div>
                  </div>
                )}
              </div>
            )}
            {tab === "Timeline" && (
              <div className="space-y-6">
                {timelineLoading ? (
                  <div className="flex justify-center py-8">
                    <Loader2 className="w-6 h-6 animate-spin text-primary" />
                  </div>
                ) : timeline.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground text-sm flex flex-col items-center gap-2">
                    <History className="w-8 h-8 opacity-40" />
                    No activity recorded for this course yet.
                  </div>
                ) : (
                  <div className="relative border-l border-border ml-3 pl-6 space-y-8">
                    {timeline.map((act) => {
                      let Icon = Edit3;
                      let colorClass = "text-secondary bg-secondary/10 border-secondary/20";
                      
                      if (act.action === "created") {
                        Icon = PlusCircle;
                        colorClass = "text-blue-400 bg-blue-400/10 border-blue-400/20";
                      } else if (act.action === "published") {
                        Icon = Globe;
                        colorClass = "text-emerald-400 bg-emerald-400/10 border-emerald-400/20";
                      } else if (act.action === "instructor_changed") {
                        Icon = Users;
                        colorClass = "text-amber-400 bg-amber-400/10 border-amber-400/20";
                      }

                      return (
                        <div key={act.id} className="relative group">
                          {/* Marker */}
                          <div className={`absolute -left-[38px] top-0 w-6 h-6 rounded-full border flex items-center justify-center ${colorClass}`}>
                            <Icon className="w-3 h-3" />
                          </div>
                          
                          {/* Content */}
                          <div className="glass-card p-5 transition-all duration-300 group-hover:border-primary/20">
                            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-secondary/10 border border-secondary/20 text-secondary uppercase tracking-wider font-semibold">
                                {act.action.replace("_", " ")}
                              </span>
                              <span className="text-[10px] text-muted-foreground font-mono">
                                {new Date(act.createdAt).toLocaleString()}
                              </span>
                            </div>
                            <h4 className="font-semibold text-sm mb-1">{act.details}</h4>
                            <p className="text-xs text-muted-foreground">
                              Performed by <span className="text-foreground font-medium">{act.userName}</span>
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default CourseDetails;
