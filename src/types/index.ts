export type UserRole = "teacher" | "student";

export interface UserDoc {
  uid: string;
  email: string;
  role: UserRole;
  displayName: string;
  gradeLevel?: string;
  driveFolderId?: string;
  studentCode?: string;
  activationPending?: boolean;
  // مالك الحساب الأول فقط يحمل هذا الحقل، يُفعّل يدويًا من وحدة تحكم Firebase مباشرةً
  // (لا يوجد دوال سحابية لضبطه تلقائيًا على خطة Spark)، وهو من يولّد أكواد المعلّمين الجدد.
  isOwner?: boolean;
  // كود دعوة المعلّم الذي استُخدم لإكمال التسجيل (يُحفظ كسجلّ تاريخي، لا يُعاد استخدامه لاحقًا).
  teacherInviteCode?: string;
  // مراجع اشتراك Stripe المنسوخة من دعوة المعلّم عند التسجيل، تُستعمل لاحقًا لطلب إلغاء التجديد من صفحة الدفع.
  stripeSubscriptionId?: string;
  stripeCustomerId?: string;
  // باقة الطالب المميّزة (دفعة واحدة غير متجددة لمدة سنة)، تُعرض فقط طالما studentPremiumExpiresAt في المستقبل.
  studentPremiumActive?: boolean;
  studentPremiumExpiresAt?: number;
  // بصمة الجهاز: primaryDeviceId هو الجهاز المعتمد، secondaryDeviceId جهاز إضافي مسموح به.
  biometricLocked?: boolean;
  primaryDeviceId?: string | null;
  secondaryDeviceId?: string | null;
  secondaryDeviceWindowOpen?: boolean;
  // حقول قديمة (قبل نظام primary/secondary) — تُقرأ كبديل احتياطي فقط، لا تُكتب من جديد.
  deviceId?: string;
  deviceBoundAt?: number;
  phone?: string;
  parentEmail?: string;
  createdAt: number;
}

export interface StudentCredentialDoc {
  studentId: string;
  activationCode: string;
  createdAt: number;
}

// دعوة انضمام معلّم جديد: ينشئها المالك (isOwner) برمز (code = معرّف المستند)، ويمنع هذا
// التسجيل الذاتي المفتوح لأي شخص كمعلّم من التحول إلى بوابة خلفية للتطفّل.
export interface TeacherInviteDoc {
  code: string;
  email: string;
  createdAt: number;
  used: boolean;
  // تُملأ فقط عندما يأتي الكود من ويب هوك Stripe (اشتراك معلّم مدفوع) لا من لوحة المالك اليدوية.
  stripeSubscriptionId?: string;
  stripeCustomerId?: string;
}

// دعوة تسجيل طالب: ينشئها المعلّم برمز (code = معرّف المستند)، ويُكملها الطالب بنفسه عبر
// صندوق "تسجيل طالب" بكلمة مرور من اختياره هو.
export interface StudentInviteDoc {
  code: string;
  email: string;
  displayName: string;
  phone: string;
  parentEmail?: string;
  gradeLevel?: string;
  driveFolderId?: string;
  createdAt: number;
  used: boolean;
  // تُملأ فقط عندما تأتي الدعوة من دفعة باقة الطالب المميّزة عبر Stripe.
  premiumExpiresAt?: number;
}

export interface CurriculumUnitTemplate {
  id: string;
  title: string;
  order: number;
  lessons: string[];
}

export interface CurriculumTemplateDoc {
  id?: string;
  name: string;
  order?: number;
  foundationUnits: CurriculumUnitTemplate[];
  term1Units: CurriculumUnitTemplate[];
  term2Units: CurriculumUnitTemplate[];
  createdAt: number;
  updatedAt?: number;
}

export interface GroupDoc {
  id?: string;
  name: string;
  gradeLevel?: string;
  schedule?: string;
  description?: string;
  studentIds: string[];
  createdAt: number;
  updatedAt?: number;
}

export interface SessionDoc {
  sessionId: string;
  studentId: string;
  gradeLevel?: string;
  videoTitle: string;
  driveFileId: string;
  quizPassed: boolean;
  watchedAt?: number;
  // وقت إتمام الحصة (عند إتمام حصة بلا اختبار أو اجتياز اختبارها).
  completedAt?: number;
  // نسبة درجة الطالب في اختبار الحصة (0 إلى 100) وتاريخ إتمام الاختبار.
  quizScore?: number;
  quizCompletedAt?: number;
  // بيانات المجموعة في حال رُبطت الحصة بمجموعة طلبة دفعة واحدة.
  groupId?: string;
  groupName?: string;
  batchId?: string;
  // تاريخ انعقاد الحصة بصيغة YYYY-MM-DD (اختياري حفاظًا على التوافق التام مع الجلسات السابقة التي تعتمد createdAt).
  sessionDate?: string;
  // ترتيب اختياري للحصة داخل الدرس/الوحدة لضبط التسلسل المنطقي.
  sessionOrder?: number;
  // رقم الحصة التلقائي داخل الدرس نفسه (1، 2، 3...) لضمان تسمية وترتيب موحدين.
  lessonPart?: number;
  // وصف أو ملاحظات المعلّم حول الحصة أو الواجب المطلوب.
  description?: string;
  curriculum?: {
    track: "foundation" | "term";
    term?: string;
    unit?: string;
    lesson?: string;
  };
  createdAt: number;
}

export interface QuizMedia {
  url: string;
  kind: "image" | "graph";
  label?: string;
}

export interface QuizQuestion {
  question: string;
  options: string[];
  correctAnswer: string;
  questionMedia?: QuizMedia[];
  optionMedia?: Record<string, QuizMedia[]>;
  points?: number;
  // الحل النموذجي / خطوات الحل التفصيلية للسؤال (تظهر للطالب فقط بعد إنهاء الاختبار).
  explanation?: string;
  // أشكال وجداول ورسوم توضيحية مرفقة بالحل النموذجي للسؤال (جدول إشارة، قسمة تركيبية، منحنى...).
  explanationMedia?: QuizMedia[];
}

export interface QuizDoc {
  quizId: string;
  // حقل قديم من التصميم الأول (اختبار واحد = جلسة واحدة)؛ يُقرأ كبديل احتياطي فقط للاختبارات
  // المُنشأة قبل نظام "جلسة لكل طالب"، ولا يُكتب في اختبارات جديدة.
  sessionId?: string;
  // خريطة جلسة كل طالب في هذا الاختبار (studentId -> sessionId)، تسمح بتكليف طلاب مختلفين
  // بجلساتهم الخاصة ضمن الاختبار نفسه بدل جلسة مشتركة واحدة قد لا تخص كل الطلاب المكلّفين.
  sessionIds?: string[];
  // خريطة صريحة (studentId -> sessionId) لضمان إعادة تحميل ربط كل طالب بجلسته بدقة دون خلط فهارس.
  studentSessionMap?: Record<string, string>;
  studentIds?: string[];
  // قائمة الطلاب المحفوظة داخل المسودة فقط حتى لا تتصادم المسودات مع استعلامات الطلاب قبل النشر.
  draftStudentIds?: string[];
  title?: string;
  description?: string;
  // ملاحظات أو ملخص الحل النموذجي العام للاختبار (اختياري).
  modelSolution?: string;
  gradeLevel?: string;
  type?: "daily" | "comprehensive";
  curriculum?: {
    track: "foundation" | "term";
    term?: string;
    unit?: string;
    lesson?: string;
  };
  createdAt?: number;
  updatedAt?: number;
  questions: QuizQuestion[];
  // نسبة النجاح المطلوبة من مجموع النقاط (افتراضيًا 100%، أي إجابة كاملة صحيحة).
  passThreshold?: number;
  shuffleOptions?: boolean;
  shuffleQuestions?: boolean;
  // مسودة غير منشورة (لا يراها الطلاب إطلاقًا) مقابل منشورة؛ الاختبارات القديمة بلا هذا الحقل
  // تُعامل كمنشورة تلقائيًا حفاظًا على التوافق.
  status?: "draft" | "published";
}

export interface QuizQuestionAttemptResult {
  questionIndex: number;
  question: string;
  chosenAnswer: string;
  correctAnswer: string;
  isCorrect: boolean;
  points: number;
  earnedPoints: number;
  explanation?: string;
}

export interface QuizAttemptDoc {
  id?: string;
  studentId: string;
  quizId: string;
  quizTitle?: string;
  sessionId?: string;
  attemptNumber: number;
  scorePercent: number;
  earnedPoints: number;
  totalPoints: number;
  passed: boolean;
  passThreshold?: number;
  wrongQuestionIndices: number[];
  questionResults: QuizQuestionAttemptResult[];
  submittedAt: number;
  // مؤشرات أمان ونزاهة الاختبار (عدد وسجل تنبيهات مغادرة النافذة/محاولات التصوير/مشاركة الشاشة).
  securityViolationsCount?: number;
  securityEvents?: string[];
}

export interface QuizSolutionViewDoc {
  id?: string;
  studentId: string;
  quizId: string;
  quizTitle?: string;
  openCount: number;
  firstOpenedAt: number;
  lastOpenedAt: number;
  openedTimestamps: number[];
}

export interface NoteDoc {
  noteId: string;
  sessionId: string;
  studentId: string;
  label: string;
  timestampSeconds: number;
  createdAt: number;
}
