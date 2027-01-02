/* ============================================================
   LEARNSPHERE STUDENT DASHBOARD
   Complete JavaScript — Part 1
   Firebase SDK 12.2.1
============================================================ */

import { auth, db } from "./firebase.js";

import {
    onAuthStateChanged,
    signOut
} from "https://www.gstatic.com/firebasejs/12.2.1/firebase-auth.js";

import {
    doc,
    getDoc,
    collection,
    query,
    where,
    getDocs,
    addDoc,
    setDoc,
    updateDoc,
    deleteDoc,
    serverTimestamp,
    runTransaction
} from "https://www.gstatic.com/firebasejs/12.2.1/firebase-firestore.js";


/* ============================================================
   1. GLOBAL VARIABLES
============================================================ */

let currentStudent = null;

let studentCourses = [];
let studentEnrollments = [];
let studentResults = [];
let studentCertificates = [];
let completedLessons = [];

let studentAnnouncements = [];
let studentNotifications = [];

let studentPastQuestions = [];
let studentPracticeQuestions = [];

let studentNotes = [];
let studentStudyPlans = [];

let activeNotificationFilter = "all";
let activePlanFilter = "all";

let editingNoteId = null;
let editingStudyPlanId = null;

let currentPracticeQuestions = [];
let currentPracticeIndex = 0;
let practiceAnswers = {};
let practiceSubmitted = false;

let currentPastQuestions = [];
let currentPastQuestionIndex = 0;
let pastQuestionAnswers = {};
let pastQuestionSubmitted = false;
let currentPastQuestionIsTheory = false;
let selectedPastQuestionGroup = null;

let activeAIStudyMode = "explain";
let aiConversationHistory = [];
let activeAIConversationId = null;
let aiIsLoading = false;

let dashboardInitialized = false;


/* ============================================================
   LEARNSPHERE XP SYSTEM
============================================================ */


/* XP LEVEL THRESHOLDS */

const XP_LEVELS = [
    {
        name: "Beginner",
        minimum: 0,
        maximum: 499,
        next: 500
    },
    {
        name: "Intermediate",
        minimum: 500,
        maximum: 1499,
        next: 1500
    },
    {
        name: "Advanced",
        minimum: 1500,
        maximum: 2999,
        next: 3000
    },
    {
        name: "Expert",
        minimum: 3000,
        maximum: Infinity,
        next: null
    }
];


/* XP REWARDS */

const XP_REWARDS = {
    lesson_completed: 10,
    practice_completed: 15,
    practice_bonus: 10,
    mock_exam_completed: 20,
    weekly_streak: 50
};
// =========================================
// LEARNSPHERE ACHIEVEMENTS
// =========================================

const ACHIEVEMENTS = [

    {
        id: "first_steps",
        title: "First Steps",
        description: "Complete your first lesson.",
        icon: "fa-solid fa-shoe-prints",
        category: "lessons",
        target: 1
    },

    {
        id: "knowledge_seeker",
        title: "Knowledge Seeker",
        description: "Complete 10 lessons.",
        icon: "fa-solid fa-book-open",
        category: "lessons",
        target: 10
    },

    {
        id: "dedicated_learner",
        title: "Dedicated Learner",
        description: "Complete 25 lessons.",
        icon: "fa-solid fa-graduation-cap",
        category: "lessons",
        target: 25
    },

    {
        id: "practice_champion",
        title: "Practice Champion",
        description: "Complete 10 practice sessions.",
        icon: "fa-solid fa-trophy",
        category: "practice",
        target: 10
    },

    {
        id: "perfect_streak",
        title: "Perfect Streak",
        description: "Maintain a 7-day learning streak.",
        icon: "fa-solid fa-fire",
        category: "streak",
        target: 7
    },

    {
        id: "intermediate_scholar",
        title: "Intermediate Scholar",
        description: "Reach 500 XP.",
        icon: "fa-solid fa-medal",
        category: "xp",
        target: 500
    },

    {
        id: "advanced_scholar",
        title: "Advanced Scholar",
        description: "Reach 1,500 XP.",
        icon: "fa-solid fa-award",
        category: "xp",
        target: 1500
    },

    {
        id: "learnsphere_expert",
        title: "LearnSphere Expert",
        description: "Reach 3,000 XP.",
        icon: "fa-solid fa-crown",
        category: "xp",
        target: 3000
    }

];

/* GET STUDENT LEVEL */

function getXPLevel(totalXP) {

    return XP_LEVELS.find(level =>
        totalXP >= level.minimum &&
        totalXP <= level.maximum
    ) || XP_LEVELS[0];

}


/* ESCAPE HTML */

function escapeXPHTML(value) {

    return String(value ?? "").replace(
        /[&<>"']/g,
        character => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[character]
    );

}


/* FORMAT XP ACTIVITY DATE */

function formatXPDate(timestamp) {

    if (!timestamp || typeof timestamp.toDate !== "function") {
        return "Recently";
    }

    return timestamp.toDate().toLocaleDateString(
        "en-NG",
        {
            day: "numeric",
            month: "short",
            year: "numeric"
        }
    );

}
// =========================================
// CHECK AND AWARD STUDENT ACHIEVEMENTS
// =========================================

async function checkStudentAchievements(studentId, totalXP) {
    console.log("NEW ACHIEVEMENT FUNCTION IS RUNNING");

    let currentStep = "Starting achievement check";

    try {

        // GET COMPLETED LESSONS
        currentStep = "Loading completed lessons";

        console.log("ACHIEVEMENTS: Loading completed lessons...");

        const lessonsQuery = query(
            collection(db, "completedLessons"),
            where("studentId", "==", studentId)
        );

        const lessonsSnapshot = await getDocs(lessonsQuery);

        const completedLessons = lessonsSnapshot.docs.filter(
            document => document.data().completed === true
        ).length;

        console.log(
            "ACHIEVEMENTS: Completed lessons:",
            completedLessons
        );


        // GET XP TRANSACTIONS
        currentStep = "Loading XP transactions";

        console.log("ACHIEVEMENTS: Loading XP transactions...");

        const transactionsQuery = query(
            collection(db, "xpTransactions"),
            where("studentId", "==", studentId)
        );

        const transactionsSnapshot = await getDocs(transactionsQuery);

        const transactions = transactionsSnapshot.docs.map(
            document => document.data()
        );

        console.log(
            "ACHIEVEMENTS: XP transactions:",
            transactions.length
        );


        // COUNT PRACTICE SESSIONS
        const completedPractices = transactions.filter(
            transaction =>
                transaction.activityType === "practice_completed"
        ).length;


        // CHECK WEEKLY STREAK
        const hasSevenDayStreak = transactions.some(
            transaction =>
                transaction.activityType === "weekly_streak"
        );


        // CHECK EACH ACHIEVEMENT
        for (const achievement of ACHIEVEMENTS) {

            let unlocked = false;

            switch (achievement.category) {

                case "lessons":
                    unlocked = completedLessons >= achievement.target;
                    break;

                case "practice":
                    unlocked = completedPractices >= achievement.target;
                    break;

                case "streak":
                    unlocked = hasSevenDayStreak;
                    break;

                case "xp":
                    unlocked = totalXP >= achievement.target;
                    break;

            }

            if (!unlocked) continue;


            // SAVE UNLOCKED BADGE
            currentStep = `Saving badge: ${achievement.id}`;

            console.log(
                "ACHIEVEMENTS: Saving badge:",
                achievement.id
            );

           const achievementRef = doc(
    db,
    "studentAchievements",
    studentId,
    "badges",
    achievement.id
);

// Check whether this badge already exists
const existingBadge = await getDoc(achievementRef);

if (!existingBadge.exists()) {

    await setDoc(achievementRef, {

        studentId: studentId,
        achievementId: achievement.id,
        title: achievement.title,
        description: achievement.description,
        icon: achievement.icon,
        unlockedAt: new Date()
    });

    console.log(
        "ACHIEVEMENTS: New badge unlocked:",
        achievement.id
    );

    showAchievementToast(achievement);

} else {

    console.log(
        "ACHIEVEMENTS: Badge already exists:",
        achievement.id
    );
}
           

        }

        console.log(
            "Student achievements checked successfully."
        );

    } catch (error) {

        console.error(
            "Achievement checking failed at:",
            currentStep
        );

        console.error(
            "Achievement checking error:",
            error.code,
            error.message
        );

    }

}
/* =========================================
   LOAD STUDENT ACHIEVEMENTS
========================================= */

async function loadStudentAchievements(studentId) {

    const container = document.getElementById("studentAchievementsList");

    if (!container || !studentId) return;

    try {

        const badgesRef = collection(
            db,
            "studentAchievements",
            studentId,
            "badges"
        );

        const snapshot = await getDocs(badgesRef);

        const unlockedIds = new Set(
            snapshot.docs.map(document => document.id)
        );
        // =========================================
// UPDATE ACHIEVEMENT SUMMARY
// =========================================

const totalAchievements = ACHIEVEMENTS.length;

const unlockedCount = ACHIEVEMENTS.filter(
    achievement => unlockedIds.has(achievement.id)
).length;

const remainingCount = totalAchievements - unlockedCount;

const completionPercent = totalAchievements > 0
    ? Math.round((unlockedCount / totalAchievements) * 100)
    : 0;

// Update summary numbers

document.getElementById("totalAchievementsCount").textContent =
    totalAchievements;

document.getElementById("unlockedAchievementsCount").textContent =
    unlockedCount;

document.getElementById("remainingAchievementsCount").textContent =
    remainingCount;

document.getElementById("achievementCompletionPercent").textContent =
    completionPercent + "%";

// Update overall progress bar

document.getElementById("achievementOverallProgress").style.width =
    completionPercent + "%";
        container.innerHTML = ACHIEVEMENTS.map(achievement => {

            const unlocked = unlockedIds.has(achievement.id);

            return `
                <article class="xp-achievement-card ${unlocked ? "unlocked" : "locked"}">

                    <div class="xp-achievement-icon">
                        <i class="${escapeXPHTML(achievement.icon)}"></i>
                    </div>

                    <div class="xp-achievement-content">

                        <h4>
                            ${escapeXPHTML(achievement.title)}
                        </h4>

                        <p>
                            ${escapeXPHTML(achievement.description)}
                        </p>

                        <span class="xp-achievement-status">
                            ${unlocked ? "Unlocked" : "Locked"}
                        </span>

                    </div>

                </article>
            `;

        }).join("");

        console.log(
            "Student achievements displayed:",
            snapshot.size
        );

    } catch (error) {

        console.error("Achievement display error:", error);

        container.innerHTML = `
            <div class="xp-empty-state">
                <i class="fas fa-exclamation-circle"></i>
                <p>Unable to load achievements.</p>
            </div>
        `;

    }
}
/* =========================================
   AWARD STUDENT XP
========================================= */

async function awardStudentXP(activityType, activityId, description) {

    const studentId = auth.currentUser?.uid;

    if (!studentId) {
        console.error("Cannot award XP: Student is not logged in.");
        return;
    }

    const XP_REWARDS = {
        lesson_completed: 10,
        practice_completed: 15,
        practice_bonus: 10,
        mock_exam_completed: 20,
        weekly_streak: 50
    };

    const xpAmount = XP_REWARDS[activityType];

    if (!xpAmount) {
        console.error("Invalid XP activity type:", activityType);
        return;
    }

    const transactionId =
        `${studentId}_${activityType}_${encodeURIComponent(String(activityId))}`;

    const xpRef = doc(db, "studentXP", studentId);

    const transactionRef = doc(
        db,
        "xpTransactions",
        transactionId
    );

    try {

        await runTransaction(db, async transaction => {

            const existingTransaction =
                await transaction.get(transactionRef);

            // Prevent duplicate XP rewards
            if (existingTransaction.exists()) {
                console.log("XP already awarded for:", activityId);
                return;
            }

            const xpSnapshot = await transaction.get(xpRef);

            const currentXP = xpSnapshot.exists()
                ? Number(xpSnapshot.data().totalXP || 0)
                : 0;

            const newTotalXP = currentXP + xpAmount;

            let level = "Beginner";

            if (newTotalXP >= 3000) {
                level = "Expert";
            } else if (newTotalXP >= 1500) {
                level = "Advanced";
            } else if (newTotalXP >= 500) {
                level = "Intermediate";
            }

            if (xpSnapshot.exists()) {

                transaction.update(xpRef, {
                    totalXP: newTotalXP,
                    level,
                    updatedAt: serverTimestamp()
                });

            } else {

                transaction.set(xpRef, {
                    studentId,
                    totalXP: newTotalXP,
                    level,
                    updatedAt: serverTimestamp()
                });

            }

            transaction.set(transactionRef, {
                studentId,
                xp: xpAmount,
                activityType,
                activityId: String(activityId),
                description,
                createdAt: serverTimestamp()
            });

        });

        console.log(
            `XP reward processed: +${xpAmount} XP (${activityType})`
        );

    } catch (error) {

        console.error("Student XP reward error:", error);

    }

}


/* =========================================
   AWARD XP FOR PREVIOUSLY COMPLETED LESSONS
========================================= */

async function backfillCompletedLessonXP(studentId) {

    try {

        const completedLessonsQuery = query(
            collection(db, "completedLessons"),
            where("studentId", "==", studentId)
        );

        const snapshot = await getDocs(completedLessonsQuery);

        console.log(
            "Previously completed lessons found:",
            snapshot.size
        );

        for (const lessonDoc of snapshot.docs) {

            const lesson = lessonDoc.data();

            if (
                lesson.completed !== true ||
                !lesson.courseId ||
                !lesson.lessonId
            ) {
                continue;
            }

            const activityId =
                `${lesson.courseId}_${lesson.lessonId}`;

            await awardStudentXP(
                "lesson_completed",
                activityId,
                "Completed a course lesson"
            );

        }

        console.log("Previous lesson XP backfill completed.");

    } catch (error) {

        console.error(
            "Previous lesson XP backfill error:",
            error
        );

    }

}
/* LOAD STUDENT XP */

/* LOAD STUDENT XP */

async function loadStudentXP() {

    console.log("XP CENTRE: loadStudentXP() started");

    const studentId = auth.currentUser?.uid;

    if (!studentId) {
        console.log("XP CENTRE: No authenticated student found.");
        return;
    }

    try {

        await backfillCompletedLessonXP(studentId);

        await checkAndAwardWeeklyStreak(studentId);

        const xpRef = doc(db, "studentXP", studentId);

        const xpSnapshot = await getDoc(xpRef);

        const totalXP = xpSnapshot.exists()
            ? Number(xpSnapshot.data().totalXP || 0)
            : 0;

        console.log("XP CENTRE: Total XP:", totalXP);

        const currentLevel = getXPLevel(totalXP);

        updateXPDisplay(totalXP, currentLevel);

        console.log("XP CENTRE: Checking achievements...");

        await checkStudentAchievements(studentId, totalXP);
        await loadStudentAchievements(studentId);

        await loadXPHistory(studentId);

    } catch (error) {

        console.error("Unable to load student XP:", error);

    }

}
/* UPDATE XP DISPLAY */

function updateXPDisplay(totalXP, currentLevel) {

    const totalElement =
        document.getElementById("studentTotalXP");

    const levelElement =
        document.getElementById("studentXPLevel");

    const nextLevelElement =
        document.getElementById("studentNextXPLevel");

    const progressText =
        document.getElementById("studentXPProgressText");

    const progressBar =
        document.getElementById("studentXPProgressBar");

    const nextLevelText =
        document.getElementById("studentXPNextLevelText");


    if (totalElement) {
        totalElement.textContent = `${totalXP.toLocaleString()} XP`;
    }

    if (levelElement) {
        levelElement.textContent = currentLevel.name;
    }

    if (currentLevel.next === null) {

        if (nextLevelElement) {
            nextLevelElement.textContent = "Max Level";
        }

        if (progressText) {
            progressText.textContent = "100%";
        }

        if (progressBar) {
            progressBar.style.width = "100%";
        }

        if (nextLevelText) {
            nextLevelText.textContent =
                "Congratulations! You have reached Expert level.";
        }

        return;

    }


    const progress =
        totalXP - currentLevel.minimum;

    const levelRange =
        currentLevel.next - currentLevel.minimum;

    const percentage = Math.min(
        100,
        Math.max(0, Math.round((progress / levelRange) * 100))
    );


    const nextLevel = XP_LEVELS.find(
        level => level.minimum === currentLevel.next
    );


    if (nextLevelElement) {
        nextLevelElement.textContent = nextLevel?.name || "Expert";
    }

    if (progressText) {
        progressText.textContent = `${percentage}%`;
    }

    if (progressBar) {
        progressBar.style.width = `${percentage}%`;
    }

    if (nextLevelText) {

        const remainingXP = currentLevel.next - totalXP;

        nextLevelText.textContent =
            `${remainingXP} XP remaining to reach ${nextLevel?.name || "Expert"}.`;

    }

}


/* LOAD XP HISTORY */

async function loadXPHistory(studentId) {

    const activityContainer =
        document.getElementById("studentXPActivityList");

    if (!activityContainer) return;

    try {

        const historyQuery = query(
            collection(db, "xpTransactions"),
            where("studentId", "==", studentId)
        );

        const snapshot = await getDocs(historyQuery);

        const activities = snapshot.docs.map(document => ({
            id: document.id,
            ...document.data()
        }));

        activities.sort((a, b) => {

            const dateA = a.createdAt?.toMillis?.() || 0;
            const dateB = b.createdAt?.toMillis?.() || 0;

            return dateB - dateA;

        });


        const recentActivities = activities.slice(0, 5);


        if (recentActivities.length === 0) {

            activityContainer.innerHTML = `
                <div class="xp-empty-state">
                    <i class="fas fa-star"></i>
                    <p>Your XP activities will appear here.</p>
                </div>
            `;

            return;

        }


        activityContainer.innerHTML = recentActivities.map(activity => {

            const activityIcons = {
                lesson_completed: "fa-book-open",
                practice_completed: "fa-clipboard-check",
                practice_bonus: "fa-award",
                mock_exam_completed: "fa-file-alt",
                weekly_streak: "fa-fire"
            };

            const icon =
                activityIcons[activity.activityType] || "fa-star";

            const description = escapeXPHTML(
                activity.description || "Learning activity"
            );

            const date = escapeXPHTML(
                formatXPDate(activity.createdAt)
            );

            const xp = Number(activity.xp) || 0;


            return `
                <div class="xp-activity-item">

                    <div class="xp-activity-details">

                        <span class="xp-activity-icon">
                            <i class="fas ${icon}"></i>
                        </span>

                        <div>
                            <h4>${description}</h4>
                            <p>${date}</p>
                        </div>

                    </div>

                    <span class="xp-activity-points">
                        +${xp} XP
                    </span>

                </div>
            `;

        }).join("");


    } catch (error) {

        console.error("XP history error:", error);

        activityContainer.innerHTML = `
            <div class="xp-empty-state">
                <i class="fas fa-exclamation-circle"></i>
                <p>Unable to load XP activities.</p>
            </div>
        `;

    }

}
/* =========================================
   CHECK AND AWARD 7-DAY LEARNING STREAK
========================================= */

async function checkAndAwardWeeklyStreak(studentId) {

    try {

        const historyQuery = query(
            collection(db, "xpTransactions"),
            where("studentId", "==", studentId)
        );

        const snapshot = await getDocs(historyQuery);

        // Only genuine learning activities count.
        const learningActivities = snapshot.docs
            .map(document => document.data())
            .filter(activity =>
                ["lesson_completed", "practice_completed"]
                    .includes(activity.activityType)
            );

        // Convert activity timestamps into unique calendar days.
        const uniqueDays = new Set();

        learningActivities.forEach(activity => {

            const date = toDate(activity.createdAt);

            if (!date) return;

            const dateKey = [
                date.getFullYear(),
                String(date.getMonth() + 1).padStart(2, "0"),
                String(date.getDate()).padStart(2, "0")
            ].join("-");

            uniqueDays.add(dateKey);

        });

        // Convert unique days into sorted dates.
        const learningDays = [...uniqueDays]
            .map(day => new Date(`${day}T00:00:00`))
            .sort((a, b) => a - b);

        if (learningDays.length < 7) return;

        // Find the latest consecutive learning streak.
        let streak = 1;
        let streakStart = learningDays[learningDays.length - 1];

        for (let i = learningDays.length - 1; i > 0; i--) {

            const currentDay = learningDays[i];
            const previousDay = learningDays[i - 1];

            const difference =
                (currentDay - previousDay) / (1000 * 60 * 60 * 24);

            if (difference === 1) {

                streak++;
                streakStart = previousDay;

            } else {

                break;

            }

        }

        // Allow the streak to end today or yesterday.
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const latestLearningDay =
            learningDays[learningDays.length - 1];

        const daysSinceLastActivity =
            (today - latestLearningDay) / (1000 * 60 * 60 * 24);

        if (daysSinceLastActivity > 1) return;

        if (streak < 7) return;

        // One reward per continuous streak.
        const streakStartId = [
            streakStart.getFullYear(),
            String(streakStart.getMonth() + 1).padStart(2, "0"),
            String(streakStart.getDate()).padStart(2, "0")
        ].join("-");

        await awardStudentXP(
            "weekly_streak",
            `streak_${streakStartId}`,
            "Completed a 7-day learning streak"
        );

        console.log("7-day learning streak checked.");

    } catch (error) {

        console.error("Learning streak check error:", error);

    }

}
/* ============================================================
   2. GENERAL HELPERS
============================================================ */

const $ = id => document.getElementById(id);

function setText(id, value) {
    const element = $(id);

    if (element) {
        element.textContent = value ?? "";
    }
}

function setHTML(id, value) {
    const element = $(id);

    if (element) {
        element.innerHTML = value;
    }
}

function on(id, event, callback) {
    const element = $(id);

    if (element) {
        element.addEventListener(event, callback);
    }

    return element;
}

function getStudentId() {
    return currentStudent?.uid || "";
}

function getStudentName() {

    return (
        currentStudent?.fullName ||
        currentStudent?.displayName ||
        currentStudent?.name ||
        currentStudent?.email?.split("@")[0] ||
        "Student"
    );

}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[character]);
}

function safeAlert(message) {
    window.alert(message);
}

function toDate(value) {
    if (!value) return null;

    let date;

    if (typeof value.toDate === "function") {
        date = value.toDate();
    } else if (value instanceof Date) {
        date = value;
    } else {
        date = new Date(value);
    }

    return Number.isNaN(date.getTime()) ? null : date;
}

function dateMillis(value) {
    return toDate(value)?.getTime() || 0;
}

function formatDate(value) {
    const date = toDate(value);

    if (!date) return "Date unavailable";

    return date.toLocaleDateString("en-GB", {
        day: "numeric",
        month: "long",
        year: "numeric"
    });
}

function displayEmptyState(
    message,
    icon = "fa-solid fa-folder-open"
) {
    return `
        <div class="empty-state">
            <i class="${escapeHTML(icon)}"></i>
            <p>${escapeHTML(message)}</p>
        </div>
    `;
}

function normalizeText(value) {
    return String(value ?? "")
        .trim()
        .toLowerCase();
}

function isCoursePublished(course = {}) {
    return (
        course.published === true ||
        course.isPublished === true
    );
}

function getCourseById(courseId) {
    return studentCourses.find(course =>
        String(course.id) === String(courseId)
    );
}

function isStudentEnrolled(courseId) {
    return studentEnrollments.some(enrollment =>
        String(enrollment.courseId) === String(courseId)
    );
}


/* ============================================================
   3. MOBILE SIDEBAR
============================================================ */

const sidebar = $("sidebar");
const sidebarOverlay = $("sidebarOverlay");

function openSidebar() {
    sidebar?.classList.add("open");
    sidebarOverlay?.classList.add("active");

    $("menuBtn")?.setAttribute("aria-expanded", "true");
}

function closeSidebar() {
    sidebar?.classList.remove("open");
    sidebarOverlay?.classList.remove("active");

    $("menuBtn")?.setAttribute("aria-expanded", "false");
}

on("menuBtn", "click", openSidebar);
on("closeSidebarBtn", "click", closeSidebar);
on("sidebarOverlay", "click", closeSidebar);

document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
        closeSidebar();
    }
});

window.addEventListener("resize", () => {
    if (window.innerWidth > 992) {
        closeSidebar();
    }
});


/* ============================================================
   4. DASHBOARD NAVIGATION
============================================================ */

function showDashboardSection(sectionName) {

    if (!sectionName) return;

    // Hide all dashboard sections
    document.querySelectorAll(".dashboard-section").forEach(section => {
        section.classList.remove("active");
    });

    // Remove active state from sidebar links
    document.querySelectorAll(".sidebar-link").forEach(link => {
        link.classList.remove("active");
    });

    // Show selected section
    const section = $(sectionName);

    if (section) {
        section.classList.add("active");
    }

    // Highlight matching sidebar link
    const activeLink = document.querySelector(
        `.sidebar-link[data-section="${CSS.escape(sectionName)}"]`
    );

    activeLink?.classList.add("active");

    // Close sidebar
    closeSidebar();

    // Close notification dropdown
    $("notificationDropdown")?.classList.remove("show");

}


// HANDLE ALL DASHBOARD NAVIGATION BUTTONS
document.querySelectorAll("[data-section]").forEach(link => {

    link.addEventListener("click", event => {

        const sectionName = link.dataset.section;

        if (!sectionName) return;

        event.preventDefault();

        showDashboardSection(sectionName);

    });

});


/* ============================================================
   5. FIRESTORE DATA LOADING
============================================================ */

async function loadCourses() {

    const courseMap = new Map();

    const queries = [
        query(
            collection(db, "courses"),
            where("published", "==", true)
        ),

        query(
            collection(db, "courses"),
            where("isPublished", "==", true)
        )
    ];

    const results = await Promise.allSettled(
        queries.map(courseQuery => getDocs(courseQuery))
    );

    results.forEach((result, index) => {

        if (result.status === "fulfilled") {

            result.value.docs.forEach(document => {

                courseMap.set(document.id, {
                    ...document.data(),
                    id: document.id
                });

            });

        } else {

            console.error(
                `Course query ${index + 1} failed:`,
                result.reason
            );

        }

    });

    studentCourses = [...courseMap.values()];

    console.log(
        "Loaded published courses:",
        studentCourses.length
    );

}
async function loadStudentEnrollments() {
    const snapshot = await getDocs(query(
        collection(db, "enrollments"),
        where("studentId", "==", getStudentId())
    ));

    studentEnrollments = snapshot.docs.map(document => ({
        ...document.data(),
        id: document.id
    }));

    console.log(
        "Loaded enrollments:",
        studentEnrollments.length
    );
}


async function loadStudentResults() {
    const snapshot = await getDocs(query(
        collection(db, "results"),
        where("studentId", "==", getStudentId())
    ));

    studentResults = snapshot.docs.map(document => ({
        ...document.data(),
        id: document.id
    }));

    console.log(
        "Loaded results:",
        studentResults.length
    );
}


async function loadStudentCertificates() {
    const snapshot = await getDocs(query(
        collection(db, "certificates"),
        where("studentId", "==", getStudentId())
    ));

    studentCertificates = snapshot.docs.map(document => ({
        ...document.data(),
        id: document.id
    }));

    console.log(
        "Loaded certificates:",
        studentCertificates.length
    );
}


async function loadCompletedLessons() {
    const snapshot = await getDocs(query(
        collection(db, "completedLessons"),
        where("studentId", "==", getStudentId())
    ));

    completedLessons = snapshot.docs.map(document => ({
        ...document.data(),
        id: document.id
    }));

    console.log(
        "Loaded completed lessons:",
        completedLessons.length
    );
}


async function loadStudentAnnouncements() {
    try {
        const snapshot = await getDocs(
            collection(db, "announcements")
        );

        const department = normalizeText(
            currentStudent?.department
        );

        const level = normalizeText(
            currentStudent?.level
        );

        studentAnnouncements = snapshot.docs
            .map(document => ({
                ...document.data(),
                id: document.id
            }))
            .filter(item => {
                const targetDepartment = normalizeText(
                    item.targetDepartment
                );

                const targetLevel = normalizeText(
                    item.targetLevel
                );

                return (
                    (!targetDepartment ||
                        targetDepartment === department) &&
                    (!targetLevel ||
                        targetLevel === level)
                );
            })
            .sort((a, b) =>
                dateMillis(b.createdAt) -
                dateMillis(a.createdAt)
            );

    } catch (error) {
        console.error(
            "Announcements loading error:",
            error
        );

        studentAnnouncements = [];
    }
}
/* ============================================================
   6. LOAD ALL MAIN STUDENT DATA
============================================================ */

async function loadAllStudentData() {

    console.log("Starting student dashboard data loading...");

    // STEP 1: Load courses and enrolments first
    const courseTasks = await Promise.allSettled([
        loadCourses(),
        loadStudentEnrollments()
    ]);

    courseTasks.forEach((response, index) => {

        if (response.status === "rejected") {

            console.error(
                index === 0
                    ? "Courses loading error:"
                    : "Enrollments loading error:",
                response.reason
            );

        }

    });

    // STEP 2: Display courses
    loadStudentCourses();

    loadExploreCourses();

    // STEP 3: Load all other student information
    const otherTasks = [
        ["Results", loadStudentResults],
        ["Certificates", loadStudentCertificates],
        ["Completed lessons", loadCompletedLessons],
        ["Announcements", loadStudentAnnouncements],
        ["Notifications", loadStudentNotifications],
        ["Past Questions", loadStudentPastQuestions],
        ["Practice Questions", loadStudentPracticeQuestions],

        // LearnSphere XP
        ["Student XP", loadStudentXP]
    ];

    const responses = await Promise.allSettled(
        otherTasks.map(([, task]) => task())
    );

    responses.forEach((response, index) => {

        if (response.status === "rejected") {

            console.error(
                `${otherTasks[index][0]} loading error:`,
                response.reason
            );

        }

    });

    // STEP 4: Update dashboard statistics
    updateDashboardStatistics();

    console.log(
        "All student dashboard data loading completed."
    );

}
/* ============================================================
   7. STUDENT PROFILE
============================================================ */

function loadStudentInformation() {

    if (!currentStudent) return;

    const name = getStudentName();
    const firstName = name.trim().split(/\s+/)[0];

    setText("studentName", name);
    setText("welcomeName", firstName);

    setText("profileFullName", name);
    setText("profileDetailFullName", name);

    setText(
        "profileEmail",
        currentStudent.email || ""
    );

    setText(
        "profileDetailEmail",
        currentStudent.email || ""
    );

    setText(
        "profileStudentId",
        currentStudent.studentId || "Not assigned"
    );

    setText(
        "profileDepartment",
        currentStudent.department || "Not provided"
    );

    setText(
        "profileLevel",
        currentStudent.level || "Not provided"
    );

    setText(
        "profileUniversity",
        currentStudent.university || "Kwara State University"
    );

}
/* ============================================================
   8. COURSE CARD
============================================================ */

function createCourseCard(course, type = "enrolled") {

    const image = course.image || course.thumbnail || "";

    const isEnrolled = type === "enrolled";

    const buttonText = isEnrolled
        ? "Continue Learning"
        : "View Course";

    const buttonIcon = isEnrolled
        ? "fa-arrow-right"
        : "fa-eye";

    return `
        <article class="course-card">

            <div class="course-image">

                ${
                    image
                        ? `
                            <img
                                src="${escapeHTML(image)}"
                                alt="${escapeHTML(course.title || "Course")}"
                            >
                        `
                        : `
                            <i class="fa-solid fa-book-open"></i>
                        `
                }

            </div>

            <div class="course-info">

                <h3>
                    ${escapeHTML(course.title || "Untitled Course")}
                </h3>

                <p>
                    ${escapeHTML(
                        course.description ||
                        "Explore this course and improve your knowledge."
                    )}
                </p>

                <div class="course-meta">

                    <span>
                        <i class="fa-solid fa-building"></i>
                        ${escapeHTML(course.department || "General")}
                    </span>

                    <span>
                        <i class="fa-solid fa-layer-group"></i>
                        ${escapeHTML(course.level || "All Levels")}
                    </span>

                </div>

                <a
                    href="course.html?id=${encodeURIComponent(course.id)}"
                    class="course-button"
                >
                    ${buttonText}

                    <i class="fa-solid ${buttonIcon}"></i>
                </a>

            </div>

        </article>
    `;
}
/* ============================================================
   9. MY COURSES
============================================================ */

function loadStudentCourses() {

    const fullList = $("studentCourseList");

    const overviewList = $("continueLearningContainer");

    const enrolledCourses = studentEnrollments
        .map(enrollment => {

            const course = getCourseById(enrollment.courseId);

            if (!course) {

                console.warn(
                    "Enrolled course not found:",
                    enrollment.courseId,
                    enrollment.courseTitle
                );

                return null;

            }

            return {
                ...course,
                enrollmentId: enrollment.id
            };

        })
        .filter(Boolean);

    setText("myCourseCount", enrolledCourses.length);

    if (!enrolledCourses.length) {

        const empty = displayEmptyState(
            "You have not enrolled in any available courses yet. Explore courses to get started."
        );

        if (fullList) fullList.innerHTML = empty;

        if (overviewList) overviewList.innerHTML = empty;

        return;

    }

    if (fullList) {

        fullList.innerHTML = enrolledCourses
            .map(createCourseCard)
            .join("");

    }

    if (overviewList) {

        overviewList.innerHTML = enrolledCourses
            .slice(0, 3)
            .map(createCourseCard)
            .join("");

    }

    console.log(
        "Rendered enrolled courses:",
        enrolledCourses.length
    );

}
/* ============================================================
   10. EXPLORE COURSES
============================================================ */

function displayDepartmentFilters(courses) {
    const filter = $("departmentFilter");

    if (!filter) return;

    const previousValue = filter.value;

    const departments = [
        ...new Set(
            courses
                .map(course => course.department)
                .filter(Boolean)
        )
    ].sort();

    filter.innerHTML = `
        <option value="">All Departments</option>
    `;

    departments.forEach(department => {
        const option = document.createElement("option");

        option.value = department;
        option.textContent = department;

        filter.appendChild(option);
    });

    filter.value = departments.includes(previousValue)
        ? previousValue
        : "";
}


function displayExploreCourseCards(courses) {
    const list = $("exploreCourseList");

    if (!list) return;

    setText("availableCourseCount", courses.length);

    if (!courses.length) {
        list.innerHTML = displayEmptyState(
            "No courses match your search.",
            "fa-solid fa-magnifying-glass"
        );

        return;
    }

    list.innerHTML = courses.map(course => {
        const enrolled = isStudentEnrolled(course.id);

        const image = course.image || course.thumbnail || "";

        return `
            <article class="course-card">

                <div class="course-image">

                    ${
                        image
                            ? `
                                <img
                                    src="${escapeHTML(image)}"
                                    alt="${escapeHTML(course.title)}"
                                >
                            `
                            : `
                                <i class="fa-solid fa-book-open"></i>
                            `
                    }

                </div>

                <div class="course-info">

                    <h3>
                        ${escapeHTML(course.title || "Untitled Course")}
                    </h3>

                    <p>
                        ${escapeHTML(
                            course.description ||
                            "Explore this course."
                        )}
                    </p>

                    <div class="course-meta">

                        <span>
                            ${escapeHTML(course.department || "General")}
                        </span>

                        <span>
                            ${escapeHTML(course.level || "All Levels")}
                        </span>

                    </div>

                    <button
                        type="button"
                        class="enrol-button ${enrolled ? "enrolled" : ""}"
                        data-course-id="${escapeHTML(course.id)}"
                        ${enrolled ? "disabled" : ""}
                    >

                        ${
                            enrolled
                                ? "Already Enrolled"
                                : "Enrol Now"
                        }

                    </button>

                </div>

            </article>
        `;
    }).join("");
}


function loadExploreCourses() {
    const availableCourses = studentCourses.filter(
        isCoursePublished
    );

    displayDepartmentFilters(availableCourses);

    displayExploreCourseCards(availableCourses);

    setText(
        "availableCourseCount",
        availableCourses.length
    );

    console.log(
        "Rendered explore courses:",
        availableCourses.length
    );
}


function filterExploreCourses() {
    const search = normalizeText(
        $("courseSearch")?.value
    );

    const department = $("departmentFilter")?.value || "";
    const level = $("levelFilter")?.value || "";

    const filtered = studentCourses.filter(course => {
        if (!isCoursePublished(course)) return false;

        const title = normalizeText(course.title);
        const description = normalizeText(course.description);
        const courseLevel = String(course.level || "")
            .replace(/\s*level/i, "")
            .trim();

        const matchesSearch =
            title.includes(search) ||
            description.includes(search);

        const matchesDepartment =
            !department ||
            course.department === department;

        const matchesLevel =
            !level ||
            courseLevel === level;

        return (
            matchesSearch &&
            matchesDepartment &&
            matchesLevel
        );
    });

    displayExploreCourseCards(filtered);
}

on("courseSearch", "input", filterExploreCourses);
on("departmentFilter", "change", filterExploreCourses);
on("levelFilter", "change", filterExploreCourses);


/* ============================================================
   11. ENROL IN COURSE
============================================================ */

async function enrolStudentInCourse(courseId, button) {
    const course = getCourseById(courseId);

    if (!course || !isCoursePublished(course)) {
        safeAlert("This course is not currently available.");
        return;
    }

    if (isStudentEnrolled(courseId)) {
        safeAlert("You are already enrolled in this course.");
        return;
    }

    if (button) {
        button.disabled = true;
        button.textContent = "Enrolling...";
    }

    try {
        await addDoc(collection(db, "enrollments"), {
            studentId: getStudentId(),
            studentName: getStudentName(),
            courseId: course.id,
            courseTitle: course.title || "",
            enrolledAt: serverTimestamp()
        });

        await loadStudentEnrollments();

        loadStudentCourses();
        loadExploreCourses();
        updateDashboardStatistics();

        safeAlert(
            `You have successfully enrolled in ${course.title}!`
        );

    } catch (error) {
        console.error("Course enrolment error:", error);

        safeAlert(
            error.message || "Unable to enrol in this course."
        );

        if (button) {
            button.disabled = false;
            button.textContent = "Enrol Now";
        }
    }
}

document.addEventListener("click", event => {
    const button = event.target.closest(".enrol-button");

    if (!button) return;

    enrolStudentInCourse(
        button.dataset.courseId,
        button
    );
});


/* ============================================================
   12. DASHBOARD STATISTICS
============================================================ */

function updateDashboardStatistics() {
    const enrolledCount = studentEnrollments.length;
    const lessonCount = completedLessons.length;
    const quizCount = studentResults.length;
    const certificateCount = studentCertificates.length;

    setText("enrolledCourses", enrolledCount);
    setText("completedLessons", lessonCount);
    setText("completedQuizzes", quizCount);
    setText("earnedCertificates", certificateCount);

    const totalExpectedLessons = enrolledCount * 10;

    const progress = totalExpectedLessons
        ? Math.min(
            100,
            Math.round(
                (lessonCount / totalExpectedLessons) * 100
            )
        )
        : 0;

    setText("overallProgressText", `${progress}%`);

    setText(
        "overallProgressDetails",
        `${lessonCount} lessons completed`
    );

    const progressBar = $("overallProgressBar");

    if (progressBar) {
        progressBar.style.width = `${progress}%`;
    }

    /* Weekly goal */

    const weeklyLessons = completedLessons.filter(lesson => {
        const date = toDate(
            lesson.completedAt ||
            lesson.createdAt ||
            lesson.date
        );

        if (!date) return false;

        const now = new Date();

        const startOfWeek = new Date(now);

        startOfWeek.setDate(
            now.getDate() - ((now.getDay() + 6) % 7)
        );

        startOfWeek.setHours(0, 0, 0, 0);

        return date >= startOfWeek;
    }).length;

    setText(
        "weeklyGoalText",
        `${weeklyLessons} of 5 lessons`
    );

    const weeklyProgress = Math.min(
        100,
        (weeklyLessons / 5) * 100
    );

    const weeklyBar = $("weeklyGoalProgress");

    if (weeklyBar) {
        weeklyBar.style.width = `${weeklyProgress}%`;
    }

    /* Learning streak */

    const uniqueDays = new Set(
        completedLessons
            .map(lesson => {
                const date = toDate(
                    lesson.completedAt ||
                    lesson.createdAt ||
                    lesson.date
                );

                return date
                    ? date.toDateString()
                    : null;
            })
            .filter(Boolean)
    );

    let streak = 0;
    const today = new Date();

    for (let i = 0; i < 365; i++) {
        const checkDate = new Date(today);

        checkDate.setDate(today.getDate() - i);

        if (uniqueDays.has(checkDate.toDateString())) {
            streak++;
        } else if (i === 0) {
            continue;
        } else {
            break;
        }
    }

    setText("learningStreak", streak);
}
/* ============================================================
   LEARNSPHERE STUDENT DASHBOARD
   COMPLETE JAVASCRIPT — PART 2
============================================================ */


/* ============================================================
   13. STUDENT RESULTS
============================================================ */

function displayStudentResults() {
    const list = $("studentResultList");

    if (!list) return;

    if (!studentResults.length) {
        list.innerHTML = displayEmptyState(
            "You have not completed any quizzes yet.",
            "fa-solid fa-chart-column"
        );

        return;
    }

    const sortedResults = [...studentResults].sort(
        (a, b) =>
            dateMillis(b.submittedAt || b.date) -
            dateMillis(a.submittedAt || a.date)
    );

    list.innerHTML = sortedResults.map(result => {
        const course = getCourseById(result.courseId);

        const courseTitle =
            result.courseTitle ||
            course?.title ||
            "Course";

        const pending = result.gradingStatus === "pending";

        const percentage = Number(result.percentage) || 0;

        const theoryAnswers = Array.isArray(result.answers)
            ? result.answers.filter(answer => answer.type === "theory")
            : [];

        const theoryHTML = !pending && theoryAnswers.length
            ? `
                <details class="theory-result-details">

                    <summary>
                        View Theory Marks and Feedback
                    </summary>

                    <div class="theory-result-list">

                        ${theoryAnswers.map((answer, index) => `
                            <div class="theory-result-item">

                                <h4>Question ${index + 1}</h4>

                                <p>
                                    <strong>Question:</strong>
                                    ${escapeHTML(answer.question || "")}
                                </p>

                                <p>
                                    <strong>Your Answer:</strong>
                                    ${escapeHTML(answer.answer || "No answer")}
                                </p>

                                <p>
                                    <strong>Marks Awarded:</strong>
                                    ${Number(answer.awardedMarks || 0)}
                                    /
                                    ${Number(answer.marks || 1)}
                                </p>

                                ${
                                    answer.feedback
                                        ? `
                                            <p>
                                                <strong>Instructor Feedback:</strong>
                                                ${escapeHTML(answer.feedback)}
                                            </p>
                                        `
                                        : ""
                                }

                            </div>
                        `).join("")}

                    </div>

                </details>
            `
            : "";

        return `
            <article class="result-card">

                <h3>${escapeHTML(courseTitle)}</h3>

                <p>
                    <strong>Quiz:</strong>
                    ${escapeHTML(result.quizTitle || "Course Quiz")}
                </p>

                ${
                    pending
                        ? `
                            <div class="result-pending">

                                <strong>Result Pending</strong>

                                <p>
                                    Your theory answers are waiting for marking.
                                </p>

                            </div>
                        `
                        : `
                            <div class="result-details">

                                <span>
                                    Score:
                                    ${escapeHTML(result.score ?? 0)}
                                    /
                                    ${escapeHTML(
                                        result.totalMarks ??
                                        result.totalQuestions ??
                                        0
                                    )}
                                </span>

                                <span class="result-score">
                                    ${percentage}%
                                </span>

                                <span>
                                    ${result.passed ? "Passed" : "Not passed"}
                                </span>

                            </div>

                            ${theoryHTML}
                        `
                }

                <p>
                    Date:
                    ${formatDate(result.submittedAt || result.date)}
                </p>

            </article>
        `;
    }).join("");
}


/* ============================================================
   14. STUDENT CERTIFICATES
============================================================ */

function displayStudentCertificates() {
    const list = $("studentCertificateList");

    if (!list) return;

    if (!studentCertificates.length) {
        list.innerHTML = displayEmptyState(
            "You have not earned any certificates yet.",
            "fa-solid fa-certificate"
        );

        return;
    }

    list.innerHTML = studentCertificates.map(certificate => `
        <article class="certificate-card">

            <div class="certificate-icon">
                <i class="fa-solid fa-award"></i>
            </div>

            <h3>
                ${escapeHTML(
                    certificate.courseTitle || "Completed Course"
                )}
            </h3>

            <p>
                Certificate ID:
                ${escapeHTML(
                    certificate.certificateId || certificate.id
                )}
            </p>

            <p>
                Score:
                ${escapeHTML(certificate.percentage ?? 0)}%
            </p>

            <p>
                Issued:
                ${formatDate(certificate.issuedAt)}
            </p>

            <button
                type="button"
                class="download-btn"
                data-certificate-id="${escapeHTML(certificate.id)}"
            >

                <i class="fa-solid fa-download"></i>
                Download Certificate

            </button>

        </article>
    `).join("");
}


document.addEventListener("click", event => {
    const button = event.target.closest(".download-btn");

    if (!button) return;

    downloadCertificate(button.dataset.certificateId);
});


function downloadCertificate(certificateId) {
    const certificate = studentCertificates.find(
        item => String(item.id) === String(certificateId)
    );

    if (!certificate) {
        safeAlert("Certificate not found.");
        return;
    }

    if (!window.jspdf?.jsPDF) {
        safeAlert(
            "PDF library could not load. Please refresh the page."
        );

        return;
    }

    const { jsPDF } = window.jspdf;

    const pdf = new jsPDF({
        orientation: "landscape",
        unit: "mm",
        format: "a4"
    });

    const studentName =
        certificate.studentName || getStudentName();

    const courseTitle =
        certificate.courseTitle || "Completed Course";

    const certificateNumber =
        certificate.certificateId || certificate.id;

    const score = certificate.percentage ?? 0;

    pdf.setFillColor(250, 253, 250);
    pdf.rect(0, 0, 297, 210, "F");

    pdf.setDrawColor(21, 128, 61);
    pdf.setLineWidth(2);

    pdf.rect(10, 10, 277, 190);

    pdf.setLineWidth(0.5);
    pdf.rect(15, 15, 267, 180);

    pdf.setTextColor(21, 128, 61);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(25);

    pdf.text(
        "LearnSphere",
        148.5,
        37,
        { align: "center" }
    );

    pdf.setTextColor(30, 41, 59);
    pdf.setFontSize(30);

    pdf.text(
        "CERTIFICATE OF COMPLETION",
        148.5,
        63,
        { align: "center" }
    );

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(15);
    pdf.setTextColor(71, 85, 105);

    pdf.text(
        "This certificate is proudly presented to",
        148.5,
        83,
        { align: "center" }
    );

    pdf.setFont("times", "bold");
    pdf.setFontSize(28);
    pdf.setTextColor(21, 128, 61);

    pdf.text(
        pdf.splitTextToSize(studentName, 240),
        148.5,
        105,
        { align: "center" }
    );

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(14);
    pdf.setTextColor(71, 85, 105);

    pdf.text(
        "For successfully completing the course",
        148.5,
        123,
        { align: "center" }
    );

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(20);
    pdf.setTextColor(30, 41, 59);

    pdf.text(
        pdf.splitTextToSize(courseTitle, 230),
        148.5,
        138,
        { align: "center" }
    );

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(13);

    pdf.text(
        `Final Quiz Score: ${score}%`,
        148.5,
        157,
        { align: "center" }
    );

    pdf.setFontSize(10);

    pdf.text(
        `Date Issued: ${formatDate(certificate.issuedAt)}`,
        35,
        178
    );

    pdf.text(
        `Certificate ID: ${certificateNumber}`,
        35,
        186
    );

    pdf.setDrawColor(21, 128, 61);
    pdf.line(207, 177, 262, 177);

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(13);
    pdf.setTextColor(30, 41, 59);

    pdf.text(
        "LearnSphere",
        234.5,
        184,
        { align: "center" }
    );

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(10);

    pdf.text(
        "Founder, LearnSphere",
        234.5,
        190,
        { align: "center" }
    );

    const safeName = String(studentName)
        .replace(/[^a-z0-9]/gi, "_");

    pdf.save(
        `LearnSphere_Certificate_${safeName}.pdf`
    );
}


/* ============================================================
   15. ANNOUNCEMENTS
============================================================ */

function displayStudentAnnouncements() {
    const list = $("announcementsList");

    if (!list) return;

    if (!studentAnnouncements.length) {
        list.innerHTML = displayEmptyState(
            "There are no announcements at the moment.",
            "fa-solid fa-bullhorn"
        );

        return;
    }

    list.innerHTML = studentAnnouncements.map(item => `
        <article class="announcement-card">

            ${
                item.pinned
                    ? `
                        <span class="announcement-pinned">
                            <i class="fa-solid fa-thumbtack"></i>
                            Pinned
                        </span>
                    `
                    : ""
            }

            <h3>
                ${escapeHTML(item.title || "Announcement")}
            </h3>

            <p>
                ${escapeHTML(item.message || item.content || "")}
            </p>

            <div class="announcement-meta">

                <span>
                    ${escapeHTML(item.createdByName || "LearnSphere")}
                </span>

                <span>
                    ${formatDate(item.createdAt)}
                </span>

            </div>

        </article>
    `).join("");
}


/* ============================================================
   16. NOTIFICATIONS
============================================================ */

async function loadStudentNotifications() {
    if (!getStudentId()) return;

    try {
        const snapshot = await getDocs(query(
            collection(db, "notifications"),
            where("studentId", "==", getStudentId())
        ));

        studentNotifications = snapshot.docs.map(document => ({
            ...document.data(),
            id: document.id
        })).sort((a, b) =>
            dateMillis(b.createdAt) -
            dateMillis(a.createdAt)
        );

        displayNotifications();

        console.log(
            "Loaded notifications:",
            studentNotifications.length
        );

    } catch (error) {
        console.error(
            "Notifications loading error:",
            error
        );

        studentNotifications = [];

        displayNotifications();
    }
}


function isNotificationRead(notification) {
    return (
        notification.read === true ||
        notification.isRead === true ||
        notification.status === "read"
    );
}


function displayNotifications() {
    const pageList = $("notificationPageList");
    const dropdownList = $("notificationDropdownList");

    const unread = studentNotifications.filter(
        item => !isNotificationRead(item)
    );

    setText(
        "totalNotifications",
        studentNotifications.length
    );

    setText(
        "pageUnreadNotifications",
        unread.length
    );

    setText(
        "dropdownUnreadCount",
        unread.length
    );

    setText(
        "notificationNavCount",
        unread.length
    );

    const badge = $("notificationBadge");

    if (badge) {
        badge.textContent = unread.length;
        badge.style.display = unread.length ? "inline-flex" : "none";
    }

    if (pageList) {
        let filtered = [...studentNotifications];

        if (activeNotificationFilter === "unread") {
            filtered = filtered.filter(
                item => !isNotificationRead(item)
            );
        }

        if (activeNotificationFilter === "read") {
            filtered = filtered.filter(
                item => isNotificationRead(item)
            );
        }

        if (!filtered.length) {
            pageList.innerHTML = displayEmptyState(
                "No notifications found.",
                "fa-solid fa-bell"
            );
        } else {
            pageList.innerHTML = filtered.map(
                createNotificationCard
            ).join("");
        }
    }

    if (dropdownList) {
        const recent = studentNotifications.slice(0, 5);

        if (!recent.length) {
            dropdownList.innerHTML = `
                <p class="notification-empty">
                    No notifications yet.
                </p>
            `;
        } else {
            dropdownList.innerHTML = recent.map(item => `
                <button
                    type="button"
                    class="notification-dropdown-item ${
                        isNotificationRead(item) ? "read" : "unread"
                    }"
                    data-notification-id="${escapeHTML(item.id)}"
                >

                    <strong>
                        ${escapeHTML(item.title || "Notification")}
                    </strong>

                    <span>
                        ${escapeHTML(item.message || item.content || "")}
                    </span>

                    <small>
                        ${formatDate(item.createdAt)}
                    </small>

                </button>
            `).join("");
        }
    }
}


function createNotificationCard(item) {
    const read = isNotificationRead(item);

    return `
        <article class="notification-card ${read ? "read" : "unread"}">

            <div class="notification-content">

                <h3>
                    ${escapeHTML(item.title || "Notification")}
                </h3>

                <p>
                    ${escapeHTML(item.message || item.content || "")}
                </p>

                <small>
                    ${formatDate(item.createdAt)}
                </small>

            </div>

            <div class="notification-actions">

                ${
                    !read
                        ? `
                            <button
                                type="button"
                                data-mark-notification="${escapeHTML(item.id)}"
                            >
                                Mark as read
                            </button>
                        `
                        : `
                            <span>Read</span>
                        `
                }

                <button
                    type="button"
                    data-delete-notification="${escapeHTML(item.id)}"
                >
                    Delete
                </button>

            </div>

        </article>
    `;
}


/* ============================================================
   17. NOTIFICATION FILTERS
============================================================ */

document.querySelectorAll(
    "[data-notification-filter]"
).forEach(button => {

    button.addEventListener("click", () => {

        activeNotificationFilter =
            button.dataset.notificationFilter || "all";

        document.querySelectorAll(
            "[data-notification-filter]"
        ).forEach(item => {
            item.classList.remove("active");
        });

        button.classList.add("active");

        displayNotifications();
    });
});


/* ============================================================
   18. MARK NOTIFICATION AS READ
============================================================ */

async function markNotificationAsRead(notificationId) {

    const notification = studentNotifications.find(
        item => String(item.id) === String(notificationId)
    );

    if (!notification || isNotificationRead(notification)) return;

    try {

        await updateDoc(
            doc(db, "notifications", notificationId),
            {
                read: true,
                isRead: true
            }
        );

        notification.read = true;
        notification.isRead = true;
        notification.status = "read";

        displayNotifications();

    } catch (error) {

        console.error(
            "Mark notification read error:",
            error
        );

        console.error("Error code:", error.code);
        console.error("Error message:", error.message);

        safeAlert("Unable to update this notification.");
    }
}
/* ============================================================
   19. MARK ALL NOTIFICATIONS AS READ
============================================================ */

on("notificationPageMarkAllBtn", "click", async () => {
    const unread = studentNotifications.filter(
        item => !isNotificationRead(item)
    );

    if (!unread.length) {
        safeAlert("You have no unread notifications.");
        return;
    }

    try {
        await Promise.all(
            unread.map(item =>
                updateDoc(
                    doc(db, "notifications", item.id),
                   {
    read: true,
    isRead: true
}
                )
            )
        );

        studentNotifications = studentNotifications.map(item => ({
            ...item,
            read: true,
            isRead: true,
            status: "read"
        }));

        displayNotifications();

    } catch (error) {
        console.error(
            "Mark all notifications error:",
            error
        );

        safeAlert("Unable to update all notifications.");
    }
});


/* ============================================================
   20. DELETE NOTIFICATION
============================================================ */

async function deleteStudentNotification(notificationId) {
    const confirmed = window.confirm(
        "Are you sure you want to delete this notification?"
    );

    if (!confirmed) return;

    try {
        await deleteDoc(
            doc(db, "notifications", notificationId)
        );

        studentNotifications = studentNotifications.filter(
            item => String(item.id) !== String(notificationId)
        );

        displayNotifications();

    } catch (error) {
        console.error(
            "Delete notification error:",
            error
        );

        safeAlert("Unable to delete this notification.");
    }
}


/* ============================================================
   21. NOTIFICATION BUTTON EVENTS
============================================================ */

document.addEventListener("click", event => {

    const markButton = event.target.closest(
        "[data-mark-notification]"
    );

    if (markButton) {
        markNotificationAsRead(
            markButton.dataset.markNotification
        );

        return;
    }

    const deleteButton = event.target.closest(
        "[data-delete-notification]"
    );

    if (deleteButton) {
        deleteStudentNotification(
            deleteButton.dataset.deleteNotification
        );

        return;
    }

    const dropdownButton = event.target.closest(
        ".notification-dropdown-item"
    );

    if (dropdownButton) {
        markNotificationAsRead(
            dropdownButton.dataset.notificationId
        );
    }
});


/* ============================================================
   22. NOTIFICATION DROPDOWN
============================================================ */

on("notificationBell", "click", event => {
    event.stopPropagation();

    $("notificationDropdown")?.classList.toggle("show");
});

document.addEventListener("click", event => {
    const dropdown = $("notificationDropdown");
    const bell = $("notificationBell");

    if (!dropdown || !bell) return;

    if (
        !dropdown.contains(event.target) &&
        !bell.contains(event.target)
    ) {
        dropdown.classList.remove("show");
    }
});


/* ============================================================
   23. CURRENT YEAR
============================================================ */

setText(
    "currentYear",
    new Date().getFullYear()
);

/* ============================================================
   LEARNSPHERE STUDENT DASHBOARD
   COMPLETE JAVASCRIPT — PART 3
============================================================ */


/* ============================================================
   24. LOAD STUDY PLANS
============================================================ */

async function loadStudentStudyPlans() {
    try {
        const snapshot = await getDocs(query(
            collection(db, "studyPlans"),
            where("studentId", "==", getStudentId())
        ));

        studentStudyPlans = snapshot.docs.map(document => ({
            ...document.data(),
            id: document.id
        }));

        studentStudyPlans.sort((a, b) =>
            dateMillis(a.date) - dateMillis(b.date)
        );

        displayStudyPlans();

        console.log(
            "Loaded study plans:",
            studentStudyPlans.length
        );

    } catch (error) {
        console.error("Study plans loading error:", error);

        studentStudyPlans = [];
        displayStudyPlans();
    }
}


/* ============================================================
   25. DISPLAY STUDY PLANS
============================================================ */

function displayStudyPlans() {
    const list = $("studyPlanList");

    if (!list) return;

    let plans = [...studentStudyPlans];

    if (activePlanFilter === "pending") {
        plans = plans.filter(plan =>
            plan.status !== "completed"
        );
    }

    if (activePlanFilter === "completed") {
        plans = plans.filter(plan =>
            plan.status === "completed"
        );
    }

    if (!plans.length) {
        list.innerHTML = displayEmptyState(
            "No study plans found. Create a study plan to organize your learning.",
            "fa-solid fa-calendar-check"
        );

        return;
    }

    list.innerHTML = plans.map(plan => `
        <article class="study-plan-card ${
            plan.status === "completed" ? "completed" : ""
        }">

            <div class="study-plan-content">

                <h3>
                    ${escapeHTML(plan.title || "Untitled Study Plan")}
                </h3>

                <p>
                    <i class="fa-solid fa-book"></i>
                    ${escapeHTML(plan.course || "General Study")}
                </p>

                <p>
                    <i class="fa-solid fa-calendar"></i>
                    ${formatDate(plan.date)}
                </p>

                <p>
                    <i class="fa-solid fa-clock"></i>
                    ${escapeHTML(plan.time || "No time specified")}
                    ·
                    ${escapeHTML(plan.duration || 1)} minutes
                </p>

                <p>
                    Priority:
                    <strong>
                        ${escapeHTML(plan.priority || "medium")}
                    </strong>
                </p>

                ${
                    plan.notes
                        ? `
                            <p>
                                ${escapeHTML(plan.notes)}
                            </p>
                        `
                        : ""
                }

                <span class="study-plan-status">
                    ${
                        plan.status === "completed"
                            ? "Completed"
                            : "Pending"
                    }
                </span>

            </div>

            <div class="study-plan-actions">

                ${
                    plan.status !== "completed"
                        ? `
                            <button
                                type="button"
                                data-complete-plan="${escapeHTML(plan.id)}"
                            >
                                <i class="fa-solid fa-check"></i>
                                Complete
                            </button>
                        `
                        : ""
                }

                <button
                    type="button"
                    data-edit-plan="${escapeHTML(plan.id)}"
                >
                    <i class="fa-solid fa-pen"></i>
                    Edit
                </button>

                <button
                    type="button"
                    data-delete-plan="${escapeHTML(plan.id)}"
                >
                    <i class="fa-solid fa-trash"></i>
                    Delete
                </button>

            </div>

        </article>
    `).join("");
}


/* ============================================================
   26. STUDY PLAN FILTERS
============================================================ */

document.querySelectorAll("[data-plan-filter]").forEach(button => {

    button.addEventListener("click", () => {

        activePlanFilter = button.dataset.planFilter || "all";

        document.querySelectorAll(
            "[data-plan-filter]"
        ).forEach(item => {
            item.classList.remove("active");
        });

        button.classList.add("active");

        displayStudyPlans();
    });
});


/* ============================================================
   27. RESET STUDY PLAN FORM
============================================================ */

function resetStudyPlanForm() {
    $("studyPlanForm")?.reset();

    setText("studyPlanFormHeading", "Create Study Plan");

    const idField = $("studyPlanId");

    if (idField) {
        idField.value = "";
    }

    editingStudyPlanId = null;

    const saveButton = $("saveStudyPlanBtn");

    if (saveButton) {
        saveButton.textContent = "Save Study Plan";
    }

    $("cancelStudyPlanEdit")?.classList.add("hidden");
}


/* ============================================================
   28. SAVE STUDY PLAN
============================================================ */

on("studyPlanForm", "submit", async event => {
    event.preventDefault();

    const title = $("studyPlanTitle")?.value.trim();
    const course = $("studyPlanCourse")?.value.trim();
    const date = $("studyPlanDate")?.value;
    const time = $("studyPlanTime")?.value;
    const duration = Number($("studyPlanDuration")?.value);
    const priority = $("studyPlanPriority")?.value || "medium";
    const notes = $("studyPlanNotes")?.value.trim();

    if (!title || !date || !time) {
        safeAlert("Please complete the required study plan fields.");
        return;
    }

    const saveButton = $("saveStudyPlanBtn");

    if (saveButton) {
        saveButton.disabled = true;
        saveButton.textContent = "Saving...";
    }

    const planData = {
        studentId: getStudentId(),
        title,
        course,
        date,
        time,
        duration: duration || 60,
        priority,
        notes,
        updatedAt: serverTimestamp()
    };

    try {
        if (editingStudyPlanId) {
            await updateDoc(
                doc(db, "studyPlans", editingStudyPlanId),
                planData
            );

        } else {
            await addDoc(
                collection(db, "studyPlans"),
                {
                    ...planData,
                    status: "pending",
                    createdAt: serverTimestamp()
                }
            );
        }

        await loadStudentStudyPlans();

        resetStudyPlanForm();

        safeAlert("Study plan saved successfully.");

    } catch (error) {
        console.error("Save study plan error:", error);

        safeAlert(
            error.message || "Unable to save study plan."
        );

    } finally {
        if (saveButton) {
            saveButton.disabled = false;
            saveButton.textContent = "Save Study Plan";
        }
    }
});


/* ============================================================
   29. EDIT STUDY PLAN
============================================================ */

function editStudyPlan(planId) {
    const plan = studentStudyPlans.find(
        item => item.id === planId
    );

    if (!plan) return;

    editingStudyPlanId = planId;

    $("studyPlanId").value = planId;
    $("studyPlanTitle").value = plan.title || "";
    $("studyPlanCourse").value = plan.course || "";
    $("studyPlanDate").value = plan.date || "";
    $("studyPlanTime").value = plan.time || "";
    $("studyPlanDuration").value = plan.duration || 60;
    $("studyPlanPriority").value = plan.priority || "medium";
    $("studyPlanNotes").value = plan.notes || "";

    setText("studyPlanFormHeading", "Edit Study Plan");

    const saveButton = $("saveStudyPlanBtn");

    if (saveButton) {
        saveButton.textContent = "Update Study Plan";
    }

    $("cancelStudyPlanEdit")?.classList.remove("hidden");

    $("studyPlanForm")?.scrollIntoView({
        behavior: "smooth",
        block: "center"
    });
}


on("cancelStudyPlanEdit", "click", resetStudyPlanForm);


/* ============================================================
   30. COMPLETE STUDY PLAN
============================================================ */

async function completeStudyPlan(planId) {
    try {
        await updateDoc(
            doc(db, "studyPlans", planId),
            {
                status: "completed",
                completedAt: serverTimestamp(),
                updatedAt: serverTimestamp()
            }
        );

        await loadStudentStudyPlans();

    } catch (error) {
        console.error("Complete study plan error:", error);

        safeAlert("Unable to complete this study plan.");
    }
}


/* ============================================================
   31. DELETE STUDY PLAN
============================================================ */

async function deleteStudyPlan(planId) {
    if (!window.confirm("Delete this study plan?")) return;

    try {
        await deleteDoc(
            doc(db, "studyPlans", planId)
        );

        studentStudyPlans = studentStudyPlans.filter(
            plan => plan.id !== planId
        );

        displayStudyPlans();

    } catch (error) {
        console.error("Delete study plan error:", error);

        safeAlert("Unable to delete this study plan.");
    }
}


document.addEventListener("click", event => {

    const completeButton = event.target.closest(
        "[data-complete-plan]"
    );

    if (completeButton) {
        completeStudyPlan(
            completeButton.dataset.completePlan
        );

        return;
    }

    const editButton = event.target.closest(
        "[data-edit-plan]"
    );

    if (editButton) {
        editStudyPlan(editButton.dataset.editPlan);

        return;
    }

    const deleteButton = event.target.closest(
        "[data-delete-plan]"
    );

    if (deleteButton) {
        deleteStudyPlan(deleteButton.dataset.deletePlan);
    }
});


/* ============================================================
   32. LOAD STUDENT NOTES
============================================================ */

async function loadStudentNotes() {
    try {
        const snapshot = await getDocs(query(
            collection(db, "studentNotes"),
            where("studentId", "==", getStudentId())
        ));

        studentNotes = snapshot.docs.map(document => ({
            ...document.data(),
            id: document.id
        }));

        studentNotes.sort((a, b) =>
            dateMillis(b.updatedAt || b.createdAt) -
            dateMillis(a.updatedAt || a.createdAt)
        );

        displayStudentNotes();

        console.log("Loaded notes:", studentNotes.length);

    } catch (error) {
        console.error("Notes loading error:", error);

        studentNotes = [];
        displayStudentNotes();
    }
}


/* ============================================================
   33. DISPLAY STUDENT NOTES
============================================================ */

function displayStudentNotes(searchValue = "") {
    const container = $("notesContainer");

    if (!container) return;

    const search = normalizeText(searchValue);

    const filtered = studentNotes.filter(note => {
        return (
            normalizeText(note.title).includes(search) ||
            normalizeText(note.content).includes(search)
        );
    });

    if (!filtered.length) {
        container.innerHTML = displayEmptyState(
            search
                ? "No notes match your search."
                : "You have not created any notes yet.",
            "fa-solid fa-note-sticky"
        );

        return;
    }

    container.innerHTML = filtered.map(note => `
        <article class="note-card">

            <h3>
                ${escapeHTML(note.title || "Untitled Note")}
            </h3>

            <p>
                ${escapeHTML(note.content || "")}
            </p>

            <small>
                Updated:
                ${formatDate(note.updatedAt || note.createdAt)}
            </small>

            <div class="note-actions">

                <button
                    type="button"
                    data-edit-note="${escapeHTML(note.id)}"
                >
                    <i class="fa-solid fa-pen"></i>
                    Edit
                </button>

                <button
                    type="button"
                    data-delete-note="${escapeHTML(note.id)}"
                >
                    <i class="fa-solid fa-trash"></i>
                    Delete
                </button>

            </div>

        </article>
    `).join("");
}


/* ============================================================
   34. SHOW AND HIDE NOTE FORM
============================================================ */

on("addNoteBtn", "click", () => {
    const noteForm = $("noteForm");

    if (!noteForm) return;

    noteForm.style.display = "block";

    editingNoteId = null;

    noteForm.reset();

    setText("saveNoteBtn", "Save Note");
});

on("cancelNoteBtn", "click", () => {
    const noteForm = $("noteForm");

    if (!noteForm) return;

    noteForm.style.display = "none";

    noteForm.reset();

    editingNoteId = null;

    setText("saveNoteBtn", "Save Note");
});

/* ============================================================
   35. SAVE NOTE
============================================================ */

on("noteForm", "submit", async event => {
    event.preventDefault();

    const title = $("noteTitle")?.value.trim();
    const content = $("noteContent")?.value.trim();

    if (!title || !content) {
        safeAlert("Please enter a note title and content.");
        return;
    }

    const saveButton = $("saveNoteBtn");

    if (saveButton) {
        saveButton.disabled = true;
        saveButton.textContent = "Saving...";
    }

    try {
        const noteData = {
            studentId: getStudentId(),
            title,
            content,
            updatedAt: serverTimestamp()
        };

        if (editingNoteId) {
            await updateDoc(
                doc(db, "studentNotes", editingNoteId),
                noteData
            );
        } else {
            await addDoc(
                collection(db, "studentNotes"),
                {
                    ...noteData,
                    createdAt: serverTimestamp()
                }
            );
        }

        await loadStudentNotes();

      if ($("noteForm")) {
    $("noteForm").style.display = "none";
}
        $("noteForm")?.reset();

        editingNoteId = null;

        safeAlert("Note saved successfully.");

    } catch (error) {
        console.error("Save note error:", error);

        safeAlert("Unable to save this note.");

    } finally {
        if (saveButton) {
            saveButton.disabled = false;
            saveButton.textContent = "Save Note";
        }
    }
});


/* ============================================================
   36. EDIT NOTE
============================================================ */

function editStudentNote(noteId) {
    const note = studentNotes.find(
        item => item.id === noteId
    );

    if (!note) return;

    editingNoteId = noteId;

    $("noteTitle").value = note.title || "";
    $("noteContent").value = note.content || "";

    $("noteForm").style.display = "block";

    setText("saveNoteBtn", "Update Note");

    $("noteForm")?.scrollIntoView({
        behavior: "smooth",
        block: "center"
    });
}


/* ============================================================
   37. DELETE NOTE
============================================================ */

async function deleteStudentNote(noteId) {
    if (!window.confirm("Are you sure you want to delete this note?")) {
        return;
    }

    try {
        await deleteDoc(
            doc(db, "studentNotes", noteId)
        );

        studentNotes = studentNotes.filter(
            note => note.id !== noteId
        );

        displayStudentNotes($("searchNotes")?.value || "");

    } catch (error) {
        console.error("Delete note error:", error);

        safeAlert("Unable to delete this note.");
    }
}


on("searchNotes", "input", event => {
    displayStudentNotes(event.target.value);
});


document.addEventListener("click", event => {

    const editButton = event.target.closest("[data-edit-note]");

    if (editButton) {
        editStudentNote(editButton.dataset.editNote);
        return;
    }

    const deleteButton = event.target.closest("[data-delete-note]");

    if (deleteButton) {
        deleteStudentNote(deleteButton.dataset.deleteNote);
    }
});


/* ============================================================
   38. LOAD PAST QUESTIONS — DEPARTMENT & LEVEL RESTRICTED
============================================================ */

async function loadStudentPastQuestions() {

    try {

        // STEP 1: Load published courses
        await loadCourses();

        // STEP 2: Get student's department and academic level
        const studentDepartment = String(
            currentStudent?.department || ""
        ).trim();

        const studentLevel = String(
            currentStudent?.level || ""
        ).replace(/\D/g, "");

        if (!studentDepartment || !studentLevel) {
            throw new Error(
                "Your department or academic level is missing from your student profile."
            );
        }

        console.log("Student Past Questions Department:", studentDepartment);
        console.log("Student Past Questions Level:", studentLevel);

        // STEP 3: Query questions matching BOTH department and level
        const pastQuestionsQuery = query(
            collection(db, "pastQuestions"),
            where("department", "==", studentDepartment),
            where("level", "==", studentLevel)
        );

        const snapshot = await getDocs(pastQuestionsQuery);

        // STEP 4: Store matching questions
        studentPastQuestions = snapshot.docs.map(document => ({
            ...document.data(),
            id: document.id
        }));

        // STEP 5: Sort newest first
        studentPastQuestions.sort((a, b) =>
            dateMillis(b.createdAt) -
            dateMillis(a.createdAt)
        );

        // STEP 6: Populate course dropdown
        populatePastQuestionCourseFilter();

        // STEP 7: Display questions
        displayPastQuestionLibrary();

        console.log(
            "Past Questions Available for " +
            studentDepartment + " Level " + studentLevel + ":",
            studentPastQuestions.length
        );

        console.log("Secure Past Questions Loading Completed.");

    } catch (error) {

        console.error("Past questions loading error:", error);

        studentPastQuestions = [];

        populatePastQuestionCourseFilter();

        displayPastQuestionLibrary();

    }
}
/* ============================================================
   39. PAST QUESTION COURSE FILTER
============================================================ */

function populatePastQuestionCourseFilter() {
    const filter = $("pastQuestionCourseFilter");

    if (!filter) return;

    const previous = filter.value;

    // Get all published courses
    const availableCourses = studentCourses.filter(
        isCoursePublished
    );

    filter.innerHTML = `
        <option value="">All Courses</option>
    `;

    availableCourses.forEach(course => {
        const option = document.createElement("option");

        option.value = String(course.id);
        option.textContent = course.title || "Untitled Course";

        filter.appendChild(option);
    });

    // Preserve previous selection
    if (
        [...filter.options].some(
            option => option.value === previous
        )
    ) {
        filter.value = previous;
    }
}
/* ============================================================
   39.5 GROUP PAST QUESTIONS
============================================================ */

function getGroupedPastQuestions() {

    const groups = {};

    studentPastQuestions.forEach(question => {

        const courseId = question.courseId || "";

        const session =
            question.session || question.year || "Unknown Session";

        const semester =
            question.semester || "Unknown Semester";

        const groupKey = [courseId, session, semester]
    .join("_")
    .replaceAll("/", "-");

        if (!groups[groupKey]) {

            groups[groupKey] = {
                id: groupKey,
                courseId,
                courseTitle: question.courseTitle || "",
                session,
                semester,
                questions: [],
                createdAt: question.createdAt
            };

        }

        groups[groupKey].questions.push(question);

    });

    return Object.values(groups).map(group => {

        const types = [
            ...new Set(
                group.questions.map(question =>
                    String(question.type || "mcq").toLowerCase()
                )
            )
        ];

        group.type = types.length > 1
            ? "mixed"
            : types[0];

        return group;

    });

}
/* ============================================================
   UPDATE PAST QUESTION SETUP COUNT
============================================================ */

function updatePastQuestionSetupCount() {

    if (!selectedPastQuestionGroup) return;

    const mode = $("pastQuestionMode")?.value || "all";

    let questions = selectedPastQuestionGroup.questions;

    if (mode !== "all") {
        questions = questions.filter(question =>
            String(question.type || "mcq").toLowerCase() === mode
        );
    }

    setText(
        "pastQuestionAvailableCount",
        `Available questions: ${questions.length}`
    );

}
/* UPDATE QUESTION COUNT WHEN EXAM TYPE CHANGES */

on("pastQuestionMode", "change", () => {
    updatePastQuestionSetupCount();
});
/* CUSTOM QUESTION AMOUNT CONTROL */

on("pastQuestionAmount", "change", () => {

    const customInput = $("pastQuestionCustomAmount");

    if (!customInput) return;

    const isCustom = $("pastQuestionAmount").value === "custom";

    customInput.disabled = !isCustom;

    if (!isCustom) {
        customInput.value = "";
    }

});
/* CANCEL PAST QUESTION SETUP */

on("cancelPastQuestionSetup", "click", () => {

    $("pastQuestionSetup")?.setAttribute("hidden", "");

    selectedPastQuestionGroup = null;

});
/* ============================================================
   40. DISPLAY PAST QUESTION LIBRARY
============================================================ */

function displayPastQuestionLibrary() {

    const list = $("pastQuestionList");

    if (!list) return;

    const search = normalizeText(
        $("pastQuestionSearch")?.value
    );

    const courseId =
        $("pastQuestionCourseFilter")?.value || "";

    const year =
        $("pastQuestionYearFilter")?.value || "";

    const type =
        $("pastQuestionTypeFilter")?.value || "";

    // Get grouped examinations
    const groupedQuestions = getGroupedPastQuestions();

    // Apply filters
    const filtered = groupedQuestions.filter(group => {

        const matchesSearch =
            normalizeText(group.courseTitle).includes(search) ||
            normalizeText(group.session).includes(search) ||
            group.questions.some(question =>
                normalizeText(question.question).includes(search)
            );

        const matchesCourse =
            !courseId || group.courseId === courseId;

        const matchesYear =
            !year || String(group.session).includes(year);

        const matchesType =
            !type || group.type === type;

        return (
            matchesSearch &&
            matchesCourse &&
            matchesYear &&
            matchesType
        );

    });

    setText("pastQuestionCount", filtered.length);

    if (!filtered.length) {

        list.innerHTML = displayEmptyState(
            "No past questions found. Try changing your filters.",
            "fa-solid fa-file-circle-question"
        );

        return;

    }

    // Display examination cards
    list.innerHTML = filtered.map(group => `

        <article class="past-question-card">

            <div class="past-question-card-header">

                <span class="page-tag">
                    ${escapeHTML(group.type.toUpperCase())}
                </span>

                <span>
                    ${escapeHTML(group.session)}
                </span>

            </div>

            <h3>
                ${escapeHTML(
                    group.courseTitle ||
                    getCourseById(group.courseId)?.title ||
                    "Past Question"
                )}
            </h3>

            <p>
                ${escapeHTML(group.semester)}
                Semester Examination
            </p>

            <div class="past-question-meta">

                <span>
                    <i class="fa-solid fa-file-lines"></i>
                    ${group.questions.length} Questions Available
                </span>

                <span>
                    <i class="fa-solid fa-calendar"></i>
                    ${escapeHTML(group.session)}
                </span>

            </div>

            <div class="past-question-actions">

                <button
                    type="button"
                    data-start-past-question="${escapeHTML(group.id)}"
                >
                    Start Practice
                    <i class="fa-solid fa-arrow-right"></i>
                </button>

                <button
                    type="button"
                    class="secondary-button"
                    data-view-answer-booklet="${escapeHTML(group.id)}"
                >
                    <i class="fa-solid fa-book-open"></i>
                    Answer Booklet
                </button>

            </div>

        </article>

    `).join("");

}
/* ============================================================
   41. NORMALIZE QUESTION DATA
============================================================ */

function normalizeQuestion(question) {
    const rawOptions = question.options || {};

    let options = [];

    if (Array.isArray(rawOptions)) {
        options = rawOptions.map((option, index) => ({
            key: String.fromCharCode(65 + index),
            value: typeof option === "object"
                ? option.text || option.value || ""
                : option
        }));

    } else {
        options = Object.entries(rawOptions).map(
            ([key, value]) => ({
                key,
                value: typeof value === "object"
                    ? value.text || value.value || ""
                    : value
            })
        );
    }

    return {
        ...question,
        question: question.question || question.text || "",
        options,
        correctAnswer: String(
            question.correctAnswer ??
            question.answer ??
            ""
        ).trim()
    };
}


/* ============================================================
   42. START PAST QUESTION
   SUPPORTS MCQ, THEORY AND MIXED EXAMINATIONS
============================================================ */

function startPastQuestion(group, mode, amount) {

    if (!group || !Array.isArray(group.questions)) {
        console.error("Invalid past question group.");
        return;
    }

    // Filter by examination type
    let questions = [...group.questions];

    if (mode !== "all") {

        questions = questions.filter(question => {

            const type = String(
                question.type || question.questionType || "mcq"
            ).toLowerCase();

            return type === mode;

        });

    }

    if (!questions.length) {
        alert("No questions are available for this examination type.");
        return;
    }

    // Select question quantity
    if (amount !== "all") {

        questions = questions.slice(0, Number(amount));

    }

    // Normalize selected questions
    currentPastQuestions = questions.map(question => {

        const normalized = normalizeQuestion(question);

        normalized.type = String(
            question.type || question.questionType || "mcq"
        ).toLowerCase();

        return normalized;

    });

    // Reset examination
    currentPastQuestionIndex = 0;
    pastQuestionAnswers = {};
    pastQuestionSubmitted = false;

    currentPastQuestionIsTheory =
        currentPastQuestions.every(question => question.type === "theory");

    // Set examination title
    const courseTitle =
        group.courseTitle ||
        getCourseById(group.courseId)?.title ||
        "Past Question";

    setText(
        "pastQuestionAttemptTitle",
        `${courseTitle} - ${group.session}`
    );

    // Hide setup panel
    $("pastQuestionSetup")?.setAttribute("hidden", "");

    // Open examination
    const attemptArea = $("pastQuestionAttempt");

    if (attemptArea) {

        attemptArea.hidden = false;
        attemptArea.classList.remove("hidden");

    }

    // Reset result area
    $("pastQuestionResult")?.classList.add("hidden");

    // Render first question
    renderPastQuestion();

}


/* ============================================================
   START PAST QUESTION SETUP
============================================================ */

document.addEventListener("click", event => {

    const button = event.target.closest(
        "[data-start-past-question]"
    );

    if (!button) return;

    const groupId = button.dataset.startPastQuestion;

    selectedPastQuestionGroup = getGroupedPastQuestions().find(
        group => String(group.id) === String(groupId)
    );

    if (!selectedPastQuestionGroup) {

        console.error("Past question group not found:", groupId);

        return;

    }

    $("pastQuestionAmount").value = "10";

    $("pastQuestionCustomAmount").value = "";

    $("pastQuestionCustomAmount").disabled = true;

    $("pastQuestionMode").value = "all";

    $("pastQuestionAttempt")?.setAttribute("hidden", "");

    $("pastQuestionSetup")?.removeAttribute("hidden");

    updatePastQuestionSetupCount();

});

/* ============================================================
   OPEN PAST QUESTION ANSWER BOOKLET
============================================================ */

document.addEventListener("click", event => {

    const button = event.target.closest(
        "[data-view-answer-booklet]"
    );

    if (!button) return;

    const groupId = button.dataset.viewAnswerBooklet;

    const group = getGroupedPastQuestions().find(
        item => String(item.id) === String(groupId)
    );

    if (!group) {

        console.error("Past question group not found:", groupId);

        return;

    }

    renderPastQuestionAnswerBooklet(group);

});
/* ============================================================
   BEGIN EXAMINATION
============================================================ */

on("confirmPastQuestionSetup", "click", () => {

    if (!selectedPastQuestionGroup) {

        alert("Please select a past question examination.");

        return;

    }

    const amountOption = $("pastQuestionAmount").value;

    const mode = $("pastQuestionMode").value;

    let amount = amountOption;

    if (amountOption === "custom") {

        amount = Number(
            $("pastQuestionCustomAmount").value
        );

        if (!Number.isInteger(amount) || amount < 1) {

            alert("Please enter a valid question quantity.");

            return;

        }

    }

    startPastQuestion(
        selectedPastQuestionGroup,
        mode,
        amount
    );

});
/* ============================================================
   MAIN QUESTION RENDERER
   IMPROVED MCQ AND THEORY DISPLAY
============================================================ */

function renderPastQuestion() {

    const container = $("pastQuestionContainer");

    if (!container || !currentPastQuestions.length) return;

    const question = currentPastQuestions[currentPastQuestionIndex];

    const questionNumber = currentPastQuestionIndex + 1;
    const totalQuestions = currentPastQuestions.length;

    const questionType = String(
        question.type || "mcq"
    ).toLowerCase();

    const isTheory = questionType === "theory";

    const progress = (
        questionNumber / totalQuestions
    ) * 100;

    setText(
        "pastQuestionProgress",
        `Question ${questionNumber} of ${totalQuestions}`
    );

    const progressBar = $("pastQuestionProgressBar");

    if (progressBar) {
        progressBar.style.width = `${progress}%`;
    }

    const questionText = escapeHTML(
        question.question || ""
    );

    const savedAnswer =
        pastQuestionAnswers[currentPastQuestionIndex] || "";

    const questionHeader = `
        <div class="theory-question-header">

            <h3>Question ${questionNumber}</h3>

            <span class="question-type-badge">
                ${isTheory ? "THEORY" : "MCQ"}
            </span>

        </div>
    `;

    if (isTheory) {

        container.innerHTML = `

            <div class="question-card theory-question-card">

                ${questionHeader}

                <div class="theory-question-content">

                    <div class="theory-question-text">
                        ${questionText}
                    </div>

                </div>

                <div class="theory-answer-section">

                    <h3>Your Answer</h3>

                    <textarea
                        id="theoryPastQuestionAnswer"
                        class="theory-answer-input"
                        placeholder="Write your answer here..."
                        rows="12"
                        ${pastQuestionSubmitted ? "disabled" : ""}
                    >${escapeHTML(savedAnswer)}</textarea>

                </div>

            </div>

        `;

    } else {

        const selected = savedAnswer;

        const options = Array.isArray(question.options)
            ? question.options
            : [];

        container.innerHTML = `

            <div class="question-card">

                ${questionHeader}

                <div class="question-display-text">
                    ${questionText}
                </div>

                <div class="question-options">

                    ${options.map(option => `

                        <label class="question-option">

                            <input
                                type="radio"
                                name="pastQuestionAnswer"
                                value="${escapeHTML(option.key)}"
                                ${selected === option.key ? "checked" : ""}
                                ${pastQuestionSubmitted ? "disabled" : ""}
                            >

                            <span>
                                <strong>${escapeHTML(option.key)}.</strong>
                                ${escapeHTML(option.value)}
                            </span>

                        </label>

                    `).join("")}

                </div>

            </div>

        `;

    }

    onPastQuestionNavigation();

}
/* ============================================================
   PAST QUESTION NAVIGATION CONTROLLER
============================================================ */

function onPastQuestionNavigation() {

    const previousBtn = $("pastQuestionPrevious");
    const nextBtn = $("pastQuestionNext");
    const submitBtn = $("submitPastQuestionAttempt");

    if (!previousBtn || !nextBtn || !submitBtn) return;

    const current = currentPastQuestionIndex;
    const total = currentPastQuestions.length;
    const lastQuestion = current === total - 1;

    // Previous button
    previousBtn.hidden = current === 0;
    previousBtn.style.display =
        current === 0 ? "none" : "inline-flex";

    // Next button
    nextBtn.hidden = lastQuestion || pastQuestionSubmitted;
    nextBtn.style.display =
        lastQuestion || pastQuestionSubmitted
            ? "none"
            : "inline-flex";

    // Submit button
    submitBtn.hidden = !lastQuestion || pastQuestionSubmitted;
    submitBtn.style.display =
        lastQuestion && !pastQuestionSubmitted
            ? "inline-flex"
            : "none";

}


/* ============================================================
   PREVIOUS QUESTION
============================================================ */

on("pastQuestionPrevious", "click", () => {

    if (currentPastQuestionIndex <= 0) return;

    currentPastQuestionIndex--;

    renderPastQuestion();

});


/* ============================================================
   NEXT QUESTION
============================================================ */

on("pastQuestionNext", "click", () => {

    if (
        currentPastQuestionIndex >=
        currentPastQuestions.length - 1
    ) return;

    currentPastQuestionIndex++;

    renderPastQuestion();

});


/* ============================================================
   CLOSE PAST QUESTION EXAMINATION
============================================================ */

on("closePastQuestionAttempt", "click", () => {

    const confirmed = window.confirm(
        "Are you sure you want to close this examination? Your current answers will be lost."
    );

    if (!confirmed) return;

    $("pastQuestionAttempt")?.setAttribute("hidden", "");

    $("pastQuestionSetup")?.setAttribute("hidden", "");

    currentPastQuestions = [];
    currentPastQuestionIndex = 0;
    pastQuestionAnswers = {};
    pastQuestionSubmitted = false;

    selectedPastQuestionGroup = null;

});
/* ============================================================
   44. SUBMIT PAST QUESTION
   SUPPORTS MCQ, THEORY AND MIXED EXAMINATIONS
============================================================ */

on("submitPastQuestionAttempt", "click", () => {

    if (pastQuestionSubmitted) return;

    // Count unanswered questions
    const unanswered = currentPastQuestions.filter(
        (_, index) => !String(
            pastQuestionAnswers[index] || ""
        ).trim()
    ).length;

    if (unanswered && !window.confirm(
        `You have ${unanswered} unanswered question(s). Submit anyway?`
    )) {
        return;
    }

    // Separate MCQ and Theory questions
    const mcqQuestions = currentPastQuestions.filter(
        question => question.type !== "theory"
    );

    const theoryQuestions = currentPastQuestions.filter(
        question => question.type === "theory"
    );

    // Calculate MCQ score
    let score = 0;

    mcqQuestions.forEach(question => {

        const index = currentPastQuestions.indexOf(question);

        const answer = String(
            pastQuestionAnswers[index] || ""
        ).trim().toLowerCase();

        const correct = String(
            question.correctAnswer || ""
        ).trim().toLowerCase();

        if (answer && answer === correct) {
            score++;
        }

    });

    const totalMCQ = mcqQuestions.length;

    const percentage = totalMCQ
        ? Math.round((score / totalMCQ) * 100)
        : null;

    // Mark examination as submitted
    pastQuestionSubmitted = true;

    // Render current question in disabled state
    renderPastQuestion();

    // Display result
    const result = $("pastQuestionResult");

    if (result) {

        result.classList.remove("hidden");

        result.innerHTML = `

            <div class="practice-result-card">

                <h3>Examination Submitted</h3>

                <p>
                    Total Questions:
                    <strong>${currentPastQuestions.length}</strong>
                </p>

                ${
                    totalMCQ > 0
                        ? `
                            <p>
                                MCQ Score:
                                <strong>${score} / ${totalMCQ}</strong>
                            </p>

                            <p>
                                MCQ Percentage:
                                <strong>${percentage}%</strong>
                            </p>

                            <p>
                                ${
                                    percentage >= 70
                                        ? "Excellent work! Keep it up."
                                        : "Keep practising. You can improve!"
                                }
                            </p>
                        `
                        : ""
                }

                ${
                    theoryQuestions.length > 0
                        ? `
                            <p>
                                Theory Questions:
                                <strong>${theoryQuestions.length}</strong>
                            </p>

                            <p>
                                Theory answers are not automatically graded.
                                Compare your answers with the model solutions.
                            </p>
                        `
                        : ""
                }

                <button
                    type="button"
                    id="reviewPastQuestionAnswers"
                >
                    Review Answers
                </button>

            </div>

        `;

    }

});


/* ============================================================
   REVIEW ANSWERS
   CLEAN AND WELL-SPACED REVIEW LAYOUT
============================================================ */

function renderPastQuestionReview() {

    const container = $("pastQuestionContainer");

    if (!container) return;

    container.innerHTML = currentPastQuestions.map(
        (question, index) => {

            const isTheory = question.type === "theory";

            const studentAnswer = String(
                pastQuestionAnswers[index] || ""
            ).trim();

            const correctAnswer = String(
                question.correctAnswer || ""
            ).trim();

            const explanation = String(
                question.explanation || ""
            ).trim();

            const isCorrect =
                studentAnswer.toLowerCase() ===
                correctAnswer.toLowerCase();

            // THEORY REVIEW
            if (isTheory) {

                return `
                    <article class="question-review-card theory-review-card">

                        <div class="review-card-header">
                            <h3>Question ${index + 1}</h3>
                            <span class="question-type-badge">
                                THEORY
                            </span>
                        </div>

                        <div class="review-question-section">
                            <span class="review-section-label">
                                QUESTION
                            </span>

                            <div class="review-question-text">
                                ${escapeHTML(question.question || "")}
                            </div>
                        </div>

                        <div class="review-answer-section student-review-answer">

                            <h4>Your Answer</h4>

                            <div class="review-answer-content">
                                ${escapeHTML(
                                    studentAnswer || "No answer submitted."
                                )}
                            </div>

                        </div>

                        <div class="review-answer-section model-review-answer">

                            <h4>Model Answer / Worked Solution</h4>

                            <div class="review-answer-content">
                                ${escapeHTML(
                                    explanation || "No model answer provided."
                                )}
                            </div>

                        </div>

                        <div class="review-assessment">
                            <strong>Assessment:</strong>
                            Theory answers require manual assessment.
                        </div>

                    </article>
                `;
            }

            // MCQ REVIEW
            return `
                <article class="question-review-card">

                    <div class="review-card-header">
                        <h3>Question ${index + 1}</h3>

                        <span class="question-type-badge">
                            MCQ
                        </span>
                    </div>

                    <div class="review-question-section">
                        <span class="review-section-label">
                            QUESTION
                        </span>

                        <div class="review-question-text">
                            ${escapeHTML(question.question || "")}
                        </div>
                    </div>

                    <div class="review-answer-section student-review-answer">
                        <h4>Your Answer</h4>

                        <div class="review-answer-content">
                            ${escapeHTML(
                                studentAnswer || "Not answered"
                            )}
                        </div>
                    </div>

                    <div class="review-answer-section model-review-answer">
                        <h4>Correct Answer</h4>

                        <div class="review-answer-content">
                            ${escapeHTML(
                                correctAnswer || "Not provided"
                            )}
                        </div>
                    </div>

                    <div class="review-status ${isCorrect ? "review-correct" : "review-incorrect"}">
                        ${isCorrect ? "✓ Correct Answer" : "✕ Incorrect Answer"}
                    </div>

                    ${
                        explanation
                            ? `
                                <div class="review-explanation">
                                    <h4>Explanation</h4>
                                    <div class="review-answer-content">
                                        ${escapeHTML(explanation)}
                                    </div>
                                </div>
                            `
                            : ""
                    }

                </article>
            `;

        }
    ).join("");

}
/* ============================================================
   REVIEW BUTTON
============================================================ */

document.addEventListener("click", event => {

    if (
        event.target.closest("#reviewPastQuestionAnswers")
    ) {

        renderPastQuestionReview();

    }

});
/* ============================================================
   44.4 PAST QUESTION ANSWER BOOKLET - FIRESTORE
============================================================ */

async function savePastQuestionBooklet(group, status = "saved") {

    const user = auth.currentUser;

    if (!user) {
        throw new Error("Please log in to save your answers.");
    }

    const bookletId = String(group.id);

    const answers = {};

    group.questions.forEach((question, index) => {

        const key = `${bookletId}_${index}`;

        answers[index] =
            window.pastQuestionBookletAnswers?.[key] || "";

    });

    const bookletRef = doc(
        db,
        "pastQuestionAnswers",
        user.uid,
        "booklets",
        bookletId
    );

    await setDoc(bookletRef, {

        studentId: user.uid,

        courseId: group.courseId || "",

        courseTitle: group.courseTitle || "",

        session: group.session || "",

        semester: group.semester || "",

        answers,

        status,

        updatedAt: serverTimestamp()

    }, {
        merge: true
    });

    return true;
}
/* ============================================================
   44.5 PAST QUESTION ANSWER BOOKLET
   ONLINE ANSWERING + PRINTABLE VERSION
============================================================ */

async function renderPastQuestionAnswerBooklet(group) {

    if (!group || !group.questions?.length) return;

    // Initialize online answer storage.
    window.pastQuestionBookletAnswers =
        window.pastQuestionBookletAnswers || {};

    // Load saved answers without preventing the booklet from opening.
    try {

        await loadPastQuestionBookletAnswers(group);

    } catch (error) {

        console.error(
            "Unable to load saved booklet answers:",
            error
        );

    }

    const container = $("pastQuestionContainer");

    if (!container) return;

    // Preserve online answers while the page remains open.
    window.pastQuestionBookletAnswers =
        window.pastQuestionBookletAnswers || {};

    const courseTitle =
        group.courseTitle ||
        getCourseById(group.courseId)?.title ||
        "Past Question";

    const bookletKey = String(group.id);
    window.activePastQuestionBookletGroup = group;

    setText(
        "pastQuestionAttemptTitle",
        `${courseTitle} - Answer Booklet`
    );

    setText(
        "pastQuestionProgress",
        `${group.questions.length} Questions`
    );

    container.innerHTML = `
        <div class="answer-booklet">

            <div class="answer-booklet-header">
                <h3>${escapeHTML(courseTitle)}</h3>

                <p>
                    Session:
                    ${escapeHTML(group.session || "Not specified")}
                </p>

                <p>
                    Semester:
                    ${escapeHTML(group.semester || "Not specified")}
                </p>

                <p>
                    Total Questions:
                    ${group.questions.length}
                </p>

                <div class="answer-booklet-actions">

    <button
        type="button"
        class="primary-button"
        id="savePastQuestionBooklet">
        <i class="fa-solid fa-floppy-disk"></i>
        Save Answers
    </button>

    <button
        type="button"
        class="primary-button"
        id="submitPastQuestionBooklet">
        <i class="fa-solid fa-paper-plane"></i>
        Submit Answers
    </button>

    <button
        type="button"
        class="secondary-button"
        id="printPastQuestionBooklet">
        <i class="fa-solid fa-print"></i>
        Print Answer Booklet
    </button>

</div>
            </div>

            ${group.questions.map((rawQuestion, index) => {

                const question = normalizeQuestion(rawQuestion);

                const type = String(
                    rawQuestion.type ||
                    rawQuestion.questionType ||
                    "mcq"
                ).toLowerCase();

                const isTheory = type === "theory";

                const answerKey = `${bookletKey}_${index}`;

                const savedAnswer =
                    window.pastQuestionBookletAnswers[answerKey] || "";

                return `
                    <article class="answer-booklet-question">

                        <div class="answer-booklet-question-header">

                            <h3>
                                Question ${index + 1}
                            </h3>

                            <span class="question-type-badge">
                                ${isTheory ? "THEORY" : "MCQ"}
                            </span>

                        </div>

                        <div class="answer-booklet-question-text">
                            ${escapeHTML(question.question)}
                        </div>

                        ${
                            !isTheory
                                ? `
                                    <div class="question-options">
                                        ${question.options.map(option => `
                                            <div class="question-option">
                                                <span>
                                                    ${escapeHTML(option.key)}.
                                                    ${escapeHTML(option.value)}
                                                </span>
                                            </div>
                                        `).join("")}
                                    </div>
                                `
                                : ""
                        }

                        <div class="theory-answer-section">

                            <h4>
                                ${isTheory ? "Your Answer" : "Your Selected Answer"}
                            </h4>

                            <textarea
                                class="answer-booklet-input"
                                data-booklet-answer="${escapeHTML(answerKey)}"
                                placeholder="Write your answer here..."
                                rows="${isTheory ? 8 : 2}"
                            >${escapeHTML(savedAnswer)}</textarea>

                            <div class="answer-booklet-print-space"></div>

                        </div>

                    </article>
                `;

            }).join("")}

        </div>
    `;

    // Save answers as students type.
    container.querySelectorAll("[data-booklet-answer]").forEach(input => {

        input.addEventListener("input", () => {

            const key = input.dataset.bookletAnswer;

            window.pastQuestionBookletAnswers[key] = input.value;

        });

    });

    // Hide examination navigation.
    $("pastQuestionPrevious").style.display = "none";
    $("pastQuestionNext").style.display = "none";
    $("submitPastQuestionAttempt").style.display = "none";

    $("pastQuestionResult")?.classList.add("hidden");

    $("pastQuestionSetup")?.setAttribute("hidden", "");

    // Open the booklet.
    const attemptArea = $("pastQuestionAttempt");

    if (attemptArea) {

        attemptArea.hidden = false;
        attemptArea.classList.remove("hidden");

    }

    container.scrollIntoView({
        behavior: "smooth",
        block: "start"
    });

}


/* PRINT ANSWER BOOKLET */

document.addEventListener("click", event => {

    const button = event.target.closest(
        "#printPastQuestionBooklet"
    );

    if (!button) return;

    window.print();

});
/* ============================================================
   45. LOAD PRACTICE QUESTIONS — DEPARTMENT & LEVEL RESTRICTED
============================================================ */

async function loadStudentPracticeQuestions() {

    console.log("Starting Practice Questions loading...");

    try {

        // STEP 1: Load published courses
        await loadCourses();

        console.log(
            "Courses available for Practice Questions:",
            studentCourses.length
        );

        // STEP 2: Get student's department and academic level
        const studentDepartment = String(
            currentStudent?.department || ""
        ).trim();

        const studentLevel = String(
            currentStudent?.level || ""
        ).replace(/\D/g, "");

        if (!studentDepartment || !studentLevel) {

            throw new Error(
                "Your department or academic level is missing from your student profile."
            );

        }

        console.log(
            "Student Practice Questions Department:",
            studentDepartment
        );

        console.log(
            "Student Practice Questions Level:",
            studentLevel
        );

        // STEP 3: Query questions matching BOTH department and level
        const practiceQuestionsQuery = query(
            collection(db, "practiceQuestions"),
            where("department", "==", studentDepartment),
            where("level", "==", studentLevel)
        );

        const snapshot = await getDocs(
            practiceQuestionsQuery
        );

        console.log(
            "Firestore Practice Questions for " +
            studentDepartment + " Level " + studentLevel + ":",
            snapshot.size
        );

        // STEP 4: Store returned questions
        studentPracticeQuestions = snapshot.docs.map(document => ({
            ...document.data(),
            id: document.id
        }));

        // STEP 5: Sort newest first
        studentPracticeQuestions.sort((a, b) =>
            dateMillis(b.createdAt) -
            dateMillis(a.createdAt)
        );

        // STEP 6: Log available questions
        console.log(
            "Practice Questions Available for " +
            studentDepartment + " Level " + studentLevel + ":",
            studentPracticeQuestions.length
        );

        // STEP 7: Populate course dropdown
        populatePracticeCourseFilter();

        // STEP 8: Display practice question library
        displayPracticeQuestionLibrary();

        console.log(
            "Secure Practice Questions loading completed successfully."
        );

    } catch (error) {

        console.error(
            "Practice questions loading error:",
            error
        );

        studentPracticeQuestions = [];

        populatePracticeCourseFilter();

        displayPracticeQuestionLibrary();

        safeAlert(
            "Unable to load Practice Questions. Please check your connection and try again."
        );

    }
}
/* ============================================================
   46. PRACTICE COURSE FILTER
============================================================ */

function populatePracticeCourseFilter() {

    const filter = $("practiceCourseFilter");

    if (!filter) return;

    const previous = filter.value;

    // Get published courses
    const availableCourses = studentCourses.filter(
        isCoursePublished
    );

    // Reset dropdown
    filter.innerHTML = `
        <option value="">All Courses</option>
    `;

    // Add published courses
    availableCourses.forEach(course => {

        const option = document.createElement("option");

        option.value = String(course.id);

        option.textContent =
            course.title || "Untitled Course";

        filter.appendChild(option);

    });

    // Preserve previous selection
    if (
        [...filter.options].some(
            option => option.value === previous
        )
    ) {
        filter.value = previous;
    }

    // Debug course matching
    console.log(
        "Practice course filter options:",
        [...filter.options].map(option => ({
            id: option.value,
            title: option.textContent
        }))
    );

    console.log(
        "Unmatched Practice Question course IDs:",
        studentPracticeQuestions
            .filter(question =>
                !availableCourses.some(course =>
                    String(course.id) ===
                    String(question.courseId)
                )
            )
            .map(question => ({
                question: question.question,
                courseId: question.courseId,
                courseTitle: question.courseTitle
            }))
    );
}
/* ============================================================
   47. PRACTICE QUESTION LIBRARY
============================================================ */

function displayPracticeQuestionLibrary() {
    const courseFilter =
        $("practiceCourseFilter")?.value || "";

    const difficultyFilter =
        $("practiceDifficultyFilter")?.value || "";

    const filtered = studentPracticeQuestions.filter(question => {
        const matchesCourse =
            !courseFilter ||
            String(question.courseId) === String(courseFilter);

        const matchesDifficulty =
            !difficultyFilter ||
            normalizeText(question.difficulty) ===
            normalizeText(difficultyFilter);

        return matchesCourse && matchesDifficulty;
    });

    const countDropdown = $("practiceQuestionCount");

    if (countDropdown) {
        const previousValue = Number(countDropdown.value);

        countDropdown.innerHTML = "";

        if (filtered.length === 0) {
            const option = document.createElement("option");

            option.value = "";
            option.textContent = "No questions available";
            option.disabled = true;
            option.selected = true;

            countDropdown.appendChild(option);
        } else {
            const questionOptions = [5, 10, 15, 20, 25, 30, 40, 50]
                .filter(count => count <= filtered.length);

            // Include the exact available number if it is not already listed.
            if (!questionOptions.includes(filtered.length)) {
                questionOptions.push(filtered.length);
            }

            questionOptions.sort((a, b) => a - b);

            questionOptions.forEach(count => {
                const option = document.createElement("option");

                option.value = count;
                option.textContent = `${count} Questions`;

                countDropdown.appendChild(option);
            });

            // Keep the previous selection if it is still available.
            if (questionOptions.includes(previousValue)) {
                countDropdown.value = String(previousValue);
            } else {
                countDropdown.value = String(
                    questionOptions.includes(10)
                        ? 10
                        : questionOptions[0]
                );
            }
        }
    }

    const startButton = $("startPracticeBtn");

    if (startButton) {
        startButton.disabled = filtered.length === 0;
    }
}


on("practiceCourseFilter", "change", displayPracticeQuestionLibrary);

on("practiceDifficultyFilter", "change", displayPracticeQuestionLibrary);
/* ============================================================
   48. START PRACTICE SESSION
============================================================ */

on("startPracticeBtn", "click", () => {

    console.log("START PRACTICE BUTTON CLICKED");

    try {

        // STEP 1: Get selected filters
        const courseId =
            $("practiceCourseFilter")?.value || "";

        const difficulty =
            $("practiceDifficultyFilter")?.value || "";

        const requestedCount = Math.max(
            1,
            Number($("practiceQuestionCount")?.value) || 10
        );

        console.log("Practice filters:", {
            courseId,
            difficulty,
            requestedCount,
            totalQuestions: studentPracticeQuestions.length
        });

        // STEP 2: Filter available questions
        let questions = studentPracticeQuestions.filter(question => {

            const matchesCourse =
                !courseId ||
                String(question.courseId) === String(courseId);

            const matchesDifficulty =
                !difficulty ||
                normalizeText(question.difficulty) ===
                normalizeText(difficulty);

            return matchesCourse && matchesDifficulty;

        });

        console.log(
            "Matching Practice Questions:",
            questions.length
        );

        // STEP 3: Check question availability
        if (!questions.length) {

            safeAlert(
                "No practice questions are available for this selection."
            );

            return;
        }

        // STEP 4: Shuffle and select questions
        questions = questions
            .sort(() => Math.random() - 0.5)
            .slice(0, requestedCount)
            .map(normalizeQuestion);

        // STEP 5: Initialize practice session
        currentPracticeQuestions = questions;

        currentPracticeIndex = 0;

        practiceAnswers = {};

        practiceSubmitted = false;

        // STEP 6: Set session title
        const selectedCourse = getCourseById(courseId);

        setText(
            "practiceSessionTitle",
            selectedCourse?.title ||
            questions[0].courseTitle ||
            "Practice Session"
        );

        // STEP 7: Display question area
        const questionArea = $("practiceQuestionArea");

        if (!questionArea) {
            console.error("Practice question area not found.");
            return;
        }

        questionArea.hidden = false;

        questionArea.classList.remove("hidden");

        // STEP 8: Hide previous results
        const resultPanel = $("practiceResult");

        if (resultPanel) {
            resultPanel.hidden = true;
            resultPanel.classList.add("hidden");
            resultPanel.innerHTML = "";
        }

        // STEP 9: Render first question
        renderPracticeQuestion();

        console.log(
            "Practice session started successfully:",
            currentPracticeQuestions
        );

        // STEP 10: Scroll to question
        questionArea.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });

    } catch (error) {

        console.error(
            "START PRACTICE SESSION ERROR:",
            error
        );

        safeAlert(
            "Unable to start Practice Session. Please check the console."
        );

    }

});
/* ============================================================
   49. RENDER PRACTICE QUESTION
============================================================ */

function renderPracticeQuestion() {

    const container = $("practiceQuestionContainer");

    if (!container || !currentPracticeQuestions.length) {
        console.error("Practice question container or questions missing.");
        return;
    }

    const question =
        currentPracticeQuestions[currentPracticeIndex];

    const selected =
        practiceAnswers[currentPracticeIndex];

    // QUESTION PROGRESS
    setText(
        "practiceQuestionProgress",
        `Question ${currentPracticeIndex + 1} of ${currentPracticeQuestions.length}`
    );

    // UPDATE PROGRESS BAR
    const progress =
        ((currentPracticeIndex + 1) /
        currentPracticeQuestions.length) * 100;

    const progressBar = $("practiceProgressBar");

    if (progressBar) {
        progressBar.style.width = `${progress}%`;
    }

    // UPDATE ANSWER COUNT
    setText(
        "practiceScorePreview",
        `${Object.keys(practiceAnswers).length} answered`
    );

    // RENDER QUESTION
    container.innerHTML = `

        <div class="question-card">

            <h3>
                Question ${currentPracticeIndex + 1}
            </h3>

            <p>
                ${escapeHTML(question.question)}
            </p>

            <div class="question-options">

                ${question.options.map(option => `

                    <label class="question-option">

                        <input
                            type="radio"
                            name="practiceAnswer"
                            value="${escapeHTML(option.key)}"
                            ${selected === option.key ? "checked" : ""}
                            ${practiceSubmitted ? "disabled" : ""}
                        >

                        <span>
                            ${escapeHTML(option.key)}.
                            ${escapeHTML(option.value)}
                        </span>

                    </label>

                `).join("")}

            </div>

        </div>

    `;

    updatePracticeNavigation();

}


/* ============================================================
   49A. UPDATE PRACTICE NAVIGATION
============================================================ */

function updatePracticeNavigation() {

    const previous = $("practicePreviousBtn");

    const next = $("practiceNextBtn");

    const submit = $("submitPracticeBtn");

    const total =
        currentPracticeQuestions.length;

    const isFirst =
        currentPracticeIndex === 0;

    const isLast =
        currentPracticeIndex === total - 1;

    // PREVIOUS BUTTON
    if (previous) {

        previous.hidden = isFirst;

        previous.disabled = isFirst;

    }

    // NEXT BUTTON
    if (next) {

        next.hidden = isLast;

        next.disabled = isLast;

    }

    // SUBMIT BUTTON
    if (submit) {

        const shouldShow =
            total > 0 &&
            isLast &&
            !practiceSubmitted;

        submit.hidden = !shouldShow;

        submit.style.display =
            shouldShow ? "inline-flex" : "none";

        submit.disabled = practiceSubmitted;

        submit.textContent = "Submit Practice";

    }

    console.log("Practice navigation:", {
        totalQuestions: total,
        currentQuestion: currentPracticeIndex + 1,
        isFirst,
        isLast,
        submitVisible: submit ? !submit.hidden : false
    });

}


/* ============================================================
   49B. SAVE PRACTICE ANSWERS
============================================================ */

document.addEventListener("change", event => {

    if (event.target.name !== "practiceAnswer") {
        return;
    }

    if (practiceSubmitted) {
        return;
    }

    practiceAnswers[currentPracticeIndex] =
        event.target.value;

    setText(
        "practiceScorePreview",
        `${Object.keys(practiceAnswers).length} answered`
    );

});


/* ============================================================
   49C. PREVIOUS QUESTION
============================================================ */

on("practicePreviousBtn", "click", () => {

    if (
        currentPracticeIndex > 0 &&
        !practiceSubmitted
    ) {

        currentPracticeIndex--;

        renderPracticeQuestion();

    }

});


/* ============================================================
   49D. NEXT QUESTION
============================================================ */

on("practiceNextBtn", "click", () => {

    if (
        currentPracticeIndex <
            currentPracticeQuestions.length - 1 &&
        !practiceSubmitted
    ) {

        currentPracticeIndex++;

        renderPracticeQuestion();

    }

});
/* ============================================================
   50. SUBMIT PRACTICE SESSION
============================================================ */

on("submitPracticeBtn", "click", async () => {

    console.log("SUBMIT PRACTICE BUTTON CLICKED");

    try {

        // STEP 1: Prevent multiple submissions
        if (practiceSubmitted) {
            console.log("Practice already submitted.");
            return;
        }

        // STEP 2: Check available questions
        if (!currentPracticeQuestions.length) {
            safeAlert("No practice questions found.");
            return;
        }

        // STEP 3: Check unanswered questions
        const unanswered = currentPracticeQuestions.filter(
            (_, index) => practiceAnswers[index] === undefined
        ).length;

        if (
            unanswered > 0 &&
            !window.confirm(
                `You have ${unanswered} unanswered question(s). Submit anyway?`
            )
        ) {
            return;
        }

        // STEP 4: Calculate score
        let score = 0;
        let correctCount = 0;
        let incorrectCount = 0;

        currentPracticeQuestions.forEach((question, index) => {

            const selected = String(
                practiceAnswers[index] || ""
            ).trim().toUpperCase();

            const correct = String(
                question.correctAnswer || ""
            ).trim().toUpperCase();

            if (selected && selected === correct) {
                score++;
                correctCount++;
            } else {
                incorrectCount++;
            }

        });

        // STEP 5: Calculate percentage
        const total = currentPracticeQuestions.length;

        const percentage = Math.round(
            (score / total) * 100
        );

        // STEP 6: Mark session as submitted
        practiceSubmitted = true;

        console.log("Practice score:", {
            score,
            total,
            percentage,
            correctCount,
            incorrectCount
        });

        // STEP 7: Display result
        const result = $("practiceResult");

        if (!result) {
            console.error("practiceResult element not found.");
            return;
        }

        result.hidden = false;

        result.classList.remove("hidden");

        result.style.display = "block";

        result.innerHTML = `

            <div class="practice-result-card">

                <h3>Practice Completed!</h3>

                <div class="practice-final-score">
                    ${percentage}%
                </div>

                <p class="result-subtitle">
                    Your Final Score
                </p>

                <div class="practice-result-stats">

                    <div class="result-stat">
                        <strong>${score}</strong>
                        <span>Correct</span>
                    </div>

                    <div class="result-stat">
                        <strong>${incorrectCount}</strong>
                        <span>Incorrect</span>
                    </div>

                    <div class="result-stat">
                        <strong>${total}</strong>
                        <span>Total Questions</span>
                    </div>

                </div>

                <p class="result-feedback">

                    ${
                        percentage >= 70
                            ? "Excellent performance! Keep it up."
                            : "Keep practising. Every attempt makes you better."
                    }

                </p>

                ${
                    unanswered > 0
                        ? `<p>You left ${unanswered} question(s) unanswered.</p>`
                        : ""
                }

                <h4>Answer Review</h4>

            </div>

        `;

        // STEP 8: Render answer review
        renderPracticeReview();
        // STEP 8.1: Award practice completion XP

const practiceActivityId = `practice_${Date.now()}`;

await awardStudentXP(
    "practice_completed",
    practiceActivityId,
    "Completed a practice session"
);


// STEP 8.2: Award performance bonus

if (percentage >= 70) {

    await awardStudentXP(
        "practice_bonus",
        `${practiceActivityId}_bonus`,
        `Scored ${percentage}% in practice`
    );

}

        // STEP 9: Disable submission button
        const submitButton = $("submitPracticeBtn");

        if (submitButton) {
            submitButton.disabled = true;
            submitButton.textContent = "Practice Submitted";
        }

        // STEP 10: Scroll to results
        result.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });

        console.log("Practice submission completed successfully.");

    } catch (error) {

        console.error("Practice submission error:", error);

        safeAlert(
            "An error occurred while submitting your practice. Check the browser console."
        );

    }

});
/* ============================================================
   51. REVIEW PRACTICE ANSWERS
============================================================ */

function renderPracticeReview() {

    const container = $("practiceQuestionContainer");

    if (!container) return;

    container.innerHTML = `

        <div class="practice-review-header">
            <h3>Answer Review</h3>
            <p>Review your answers and understand the correct options.</p>
        </div>

        ${currentPracticeQuestions.map((question, index) => {

            const selected = String(
                practiceAnswers[index] || ""
            ).trim().toUpperCase();

            const correct = String(
                question.correctAnswer || ""
            ).trim().toUpperCase();

            const isCorrect =
                selected !== "" && selected === correct;

            const selectedOption = question.options.find(
                option => option.key.toUpperCase() === selected
            );

            const correctOption = question.options.find(
                option => option.key.toUpperCase() === correct
            );

            return `

                <article class="question-review-card">

                    <h4>Question ${index + 1}</h4>

                    <p>
                        ${escapeHTML(question.question)}
                    </p>

                    <p>
                        <strong>Your Answer:</strong>

                        ${
                            selectedOption
                                ? `${escapeHTML(selected)}. ${escapeHTML(selectedOption.value)}`
                                : "Not answered"
                        }
                    </p>

                    <p>
                        <strong>Correct Answer:</strong>

                        ${
                            correctOption
                                ? `${escapeHTML(correct)}. ${escapeHTML(correctOption.value)}`
                                : "Not provided"
                        }
                    </p>

                    <div class="answer-status ${
                        isCorrect ? "correct" : "incorrect"
                    }">

                        ${isCorrect ? "Correct Answer" : "Incorrect Answer"}

                    </div>

                    ${
                        question.explanation
                            ? `
                                <div class="question-explanation">
                                    <strong>Explanation</strong>

                                    <p>
                                        ${escapeHTML(question.explanation)}
                                    </p>
                                </div>
                            `
                            : ""
                    }

                </article>

            `;

        }).join("")}

    `;

}

/* ============================================================
   PART 4: LEARNSPHERE AI ASSISTANT
============================================================ */

let aiConversationId = null;
let aiChatHistory = [];
let aiStudyMode = "explain";
let aiIsSending = false;


/* ------------------------------------------------------------
   AI ELEMENT HELPERS
============================================================ */

function getAIElement(id) {
    return document.getElementById(id);
}


function getAIResponseText(data) {

    return (
        data?.reply ||
        data?.response ||
        data?.answer ||
        data?.message ||
        data?.text ||
        data?.candidates?.[0]?.content?.parts?.[0]?.text ||
        ""
    );

}


function scrollAIToBottom() {

    const container = getAIElement("aiMessages");

    if (container) {
        container.scrollTop = container.scrollHeight;
    }

}


function renderAIMessage(role, content) {

    const container = getAIElement("aiMessages");

    if (!container) return;

    const message = document.createElement("div");

    message.className =
        role === "user"
            ? "ai-message user-message"
            : "ai-message assistant-message";

    const label = role === "user"
        ? "You"
        : "LearnSphere AI";

    message.innerHTML = `
        <div class="ai-message-content">
            <strong>${label}</strong>
            <p>${escapeHTML(content).replace(/\n/g, "<br>")}</p>
        </div>
    `;

    container.appendChild(message);

    scrollAIToBottom();

}


/* ------------------------------------------------------------
   AI TYPING INDICATOR
============================================================ */

function showAITyping() {

    const container = getAIElement("aiMessages");

    if (!container) return;

    removeAITyping();

    const typing = document.createElement("div");

    typing.id = "aiTypingIndicator";
    typing.className = "ai-message assistant-message";

    typing.innerHTML = `
        <div class="ai-message-content">
            <strong>LearnSphere AI</strong>
            <p>Thinking...</p>
        </div>
    `;

    container.appendChild(typing);

    scrollAIToBottom();

}


function removeAITyping() {

    const typing = getAIElement("aiTypingIndicator");

    if (typing) typing.remove();

}


/* ------------------------------------------------------------
   STUDENT PROFILE FOR AI
============================================================ */

function getAIStudentProfile() {

    return {
        fullName:
            currentStudent?.fullName ||
            currentStudent?.displayName ||
            "",

        department:
            currentStudent?.department || "",

        level:
            String(currentStudent?.level || ""),

        university:
            currentStudent?.university ||
            currentStudent?.institution ||
            ""
    };

}


/* ------------------------------------------------------------
   AI CONVERSATION STORAGE
============================================================ */

async function saveAIConversationMessage(role, content) {

    const user = auth.currentUser;

    if (!user) return;

    try {

        const conversationsRef = collection(
            db,
            "users",
            user.uid,
            "aiConversations"
        );

        if (!aiConversationId) {

            const conversation = await addDoc(
                conversationsRef,
                {
                    title:
                        role === "user"
                            ? content.substring(0, 60)
                            : "New conversation",

                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp()
                }
            );

            aiConversationId = conversation.id;

        }

        const conversationRef = doc(
            db,
            "users",
            user.uid,
            "aiConversations",
            aiConversationId
        );

        await addDoc(
            collection(
                db,
                "users",
                user.uid,
                "aiConversations",
                aiConversationId,
                "messages"
            ),
            {
                role,
                content,
                createdAt: serverTimestamp()
            }
        );

        await updateDoc(conversationRef, {

            updatedAt: serverTimestamp(),

            ...(role === "user"
                ? { title: content.substring(0, 60) }
                : {})

        });

    } catch (error) {

        console.error(
            "Could not save AI conversation:",
            error
        );

    }

}


/* ------------------------------------------------------------
   LOAD AI CONVERSATIONS
============================================================ */

async function loadAIConversations() {

    const user = auth.currentUser;

    const container = getAIElement("aiConversationList");

    if (!user || !container) return;

    try {

        const snapshot = await getDocs(
            collection(
                db,
                "users",
                user.uid,
                "aiConversations"
            )
        );

        if (snapshot.empty) {

            container.innerHTML = `
                <p class="empty-state">
                    No previous conversations.
                </p>
            `;

            return;

        }

        const conversations = [];

        snapshot.forEach((item) => {

            conversations.push({
                id: item.id,
                ...item.data()
            });

        });

        conversations.sort((a, b) => {

            return dateMillis(b.updatedAt) -
                   dateMillis(a.updatedAt);

        });

        container.innerHTML = conversations.map((conversation) => {

            return `
                <button
                    type="button"
                    class="ai-conversation-item"
                    data-conversation-id="${escapeHTML(conversation.id)}"
                >
                    ${escapeHTML(
                        conversation.title || "New conversation"
                    )}
                </button>
            `;

        }).join("");

    } catch (error) {

        console.error(
            "Could not load AI conversations:",
            error
        );

        container.innerHTML = `
            <p class="empty-state">
                Could not load conversations.
            </p>
        `;

    }

}


/* ------------------------------------------------------------
   OPEN AI CONVERSATION
============================================================ */

async function openAIConversation(conversationId) {

    const user = auth.currentUser;

    if (!user || !conversationId || aiIsSending) return;

    try {

        const messagesSnapshot = await getDocs(
            collection(
                db,
                "users",
                user.uid,
                "aiConversations",
                conversationId,
                "messages"
            )
        );

        aiConversationId = conversationId;

        aiChatHistory = [];

        const container = getAIElement("aiMessages");

        if (container) {
            container.innerHTML = "";
        }

        const messages = [];

        messagesSnapshot.forEach((item) => {

            messages.push(item.data());

        });

        messages.sort((a, b) => {

            return dateMillis(a.createdAt) -
                   dateMillis(b.createdAt);

        });

        messages.forEach((message) => {

            const content = message.content || "";

            const isUser = message.role === "user";

            renderAIMessage(
                isUser ? "user" : "assistant",
                content
            );

            aiChatHistory.push({

                role: isUser ? "user" : "model",

                text: content

            });

        });

    } catch (error) {

        console.error(
            "Could not open AI conversation:",
            error
        );

        safeAlert("Unable to open this conversation.");

    }

}


/* ------------------------------------------------------------
   SEND MESSAGE TO LEARNSPHERE AI
============================================================ */

async function sendAIMessage(message) {

    const user = auth.currentUser;

    if (!user) {

        safeAlert("Please log in to use LearnSphere AI.");

        return;

    }

    if (!message || aiIsSending) return;

    aiIsSending = true;

    const sendButton = getAIElement("aiSendButton");

    const input = getAIElement("aiUserInput");

    if (sendButton) {
        sendButton.disabled = true;
    }

    renderAIMessage("user", message);

    // Add user message to conversation history.
    aiChatHistory.push({

        role: "user",

        text: message

    });

    await saveAIConversationMessage("user", message);

    showAITyping();

    try {

        const response = await fetch("/api/chat", {

            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify({

                message: message,

                history: aiChatHistory,

                mode: aiStudyMode,

                student: getAIStudentProfile()

            })

        });

        const data = await response.json();

        if (!response.ok || data.success === false) {

            throw new Error(
                data.error ||
                data.message ||
                `AI request failed: ${response.status}`
            );

        }

        const reply = getAIResponseText(data);

        if (!reply) {

            throw new Error(
                "The AI returned an empty response."
            );

        }

        removeAITyping();

        renderAIMessage("assistant", reply);

        // Gemini uses "model" for assistant responses.
        aiChatHistory.push({

            role: "model",

            text: reply

        });

        await saveAIConversationMessage(
            "assistant",
            reply
        );

        await loadAIConversations();

    } catch (error) {

        removeAITyping();

        console.error(
            "LearnSphere AI error:",
            error
        );

        renderAIMessage(
            "assistant",
            `Sorry, I couldn't generate a response. ${error.message || "Please try again."}`
        );

    } finally {

        aiIsSending = false;

        if (sendButton) {
            sendButton.disabled = false;
        }

        if (input) {
            input.focus();
        }

    }

}


/* ------------------------------------------------------------
   AI CHAT FORM
============================================================ */

on("aiChatForm", "submit", async (event) => {

    event.preventDefault();

    const input = getAIElement("aiUserInput");

    if (!input) return;

    const message = input.value.trim();

    if (!message || aiIsSending) return;

    input.value = "";

    await sendAIMessage(message);

});


/* ------------------------------------------------------------
   AI STUDY MODES
============================================================ */

document.querySelectorAll(".ai-study-mode-btn").forEach((button) => {

    button.addEventListener("click", () => {

        if (aiIsSending) return;

        aiStudyMode = button.dataset.mode || "explain";

        document.querySelectorAll(".ai-study-mode-btn").forEach((item) => {

            item.classList.remove("active");

        });

        button.classList.add("active");

    });

});


/* ------------------------------------------------------------
   AI SUGGESTIONS
============================================================ */

document.querySelectorAll(".ai-suggestion").forEach((button) => {

    button.addEventListener("click", async () => {

        const suggestion =
            button.dataset.prompt ||
            button.textContent.trim();

        if (!suggestion || aiIsSending) return;

        await sendAIMessage(suggestion);

    });

});


/* ------------------------------------------------------------
   NEW AI CHAT
============================================================ */

on("newAIChat", "click", () => {

    if (aiIsSending) return;

    aiConversationId = null;

    aiChatHistory = [];

    const container = getAIElement("aiMessages");

    if (container) {

        container.innerHTML = `
            <div class="ai-message assistant-message">
                <div class="ai-message-content">
                    <strong>LearnSphere AI</strong>

                    <p>
                        Hello! I'm ready to help you understand your courses,
                        prepare for exams and improve your learning.
                    </p>
                </div>
            </div>
        `;

    }

    const input = getAIElement("aiUserInput");

    if (input) input.focus();

});


/* ------------------------------------------------------------
   CLEAR AI CHAT
============================================================ */

on("clearAIChat", "click", () => {

    if (aiIsSending) return;

    aiConversationId = null;

    aiChatHistory = [];

    const container = getAIElement("aiMessages");

    if (container) {

        container.innerHTML = `
            <div class="ai-message assistant-message">
                <div class="ai-message-content">
                    <strong>LearnSphere AI</strong>

                    <p>
                        Chat cleared. What would you like to learn today?
                    </p>
                </div>
            </div>
        `;

    }

});


/* ------------------------------------------------------------
   AI CONVERSATION CLICK
============================================================ */

on("aiConversationList", "click", async (event) => {

    const button = event.target.closest(
        "[data-conversation-id]"
    );

    if (!button) return;

    await openAIConversation(
        button.dataset.conversationId
    );

});


/* ------------------------------------------------------------
   GENERATE AI PRACTICE QUESTIONS
============================================================ */

on("generateAIPractice", "click", async () => {

    if (aiIsSending) return;

    const topic =
        getAIElement("aiPracticeTopic")?.value.trim();

    const type =
        getAIElement("aiPracticeType")?.value || "mcq";

    const difficulty =
        getAIElement("aiPracticeDifficulty")?.value || "medium";

    const count = Number(
        getAIElement("aiPracticeCount")?.value || 5
    );

    if (!topic) {

        safeAlert("Enter a topic first.");

        return;

    }

    const questionCount = Math.min(
        Math.max(count, 1),
        20
    );

    const prompt = `
You are LearnSphere AI, an experienced university tutor.

Generate exactly ${questionCount} ${type} practice questions
about "${topic}".

Difficulty: ${difficulty}.

For every question include:

1. The question.
2. Four options labelled A, B, C and D (for MCQ).
3. The correct answer.
4. A short explanation.

Number every question clearly.

Put the correct answer and explanation immediately after
each question.

Make the questions suitable for university students.

Do not include an introduction or unnecessary closing remarks.
`;

    // Start a fresh quiz conversation.
    aiConversationId = null;

    aiChatHistory = [];

    aiStudyMode = "quiz";

    document.querySelectorAll(".ai-study-mode-btn").forEach((button) => {

        button.classList.toggle(
            "active",
            button.dataset.mode === "quiz"
        );

    });

    const container = getAIElement("aiMessages");

    if (container) {
        container.innerHTML = "";
    }

    await sendAIMessage(prompt);

});


/* ------------------------------------------------------------
   INITIALIZE AI
============================================================ */

async function initializeLearnSphereAI() {

    await loadAIConversations();

}

/* ============================================================
   PART 4B: PROFILE
============================================================ */

function displayStudentProfile() {

    const user = auth.currentUser;

    if (!user) return;

    const fullName =
        studentData?.fullName ||
        studentData?.displayName ||
        user.displayName ||
        "Student";

    const email =
        studentData?.email ||
        user.email ||
        "";

    const department =
        studentData?.department ||
        "";

    const level =
        studentData?.level ||
        "";

    const university =
        studentData?.university ||
        studentData?.institution ||
        "Kwara State University";

    const profileFields = {

        profileFullName: fullName,

        profileEmail: email,

        profileDetailFullName: fullName,

        profileDetailEmail: email,

        profileDepartment: department,

        profileLevel: level,

        profileUniversity: university

    };

    Object.entries(profileFields).forEach(([id, value]) => {

        const element = $(id);

        if (element) {

            element.textContent = value || "Not provided";

        }

    });

}


/* ============================================================
   PART 4C: THEME TOGGLE
============================================================ */

function applyDashboardTheme(theme) {

    const darkMode = theme !== "light";

    document.documentElement.setAttribute(
        "data-theme",
        darkMode ? "dark" : "light"
    );

    document.body.classList.toggle("dark-theme", darkMode);

    document.body.classList.toggle("light-theme", !darkMode);

    const icon = $("themeIcon");

    const text = $("themeText");

    if (icon) {

        icon.textContent = darkMode ? "☀️" : "🌙";

    }

    if (text) {

        text.textContent = darkMode ? "Light Mode" : "Dark Mode";

    }

}


function initializeThemeToggle() {

    const savedTheme =
        localStorage.getItem("learnsphere_theme") || "dark";

    applyDashboardTheme(savedTheme);

    on("themeToggle", "click", () => {

        const currentTheme =
            localStorage.getItem("learnsphere_theme") || "dark";

        const newTheme =
            currentTheme === "dark" ? "light" : "dark";

        localStorage.setItem("learnsphere_theme", newTheme);

        applyDashboardTheme(newTheme);

    });

}


/* ============================================================
   PART 4D: SIDEBAR AND MOBILE MENU
============================================================ */

function openStudentSidebar() {

    $("sidebar")?.classList.add("active");

    $("sidebarOverlay")?.classList.add("active");

    document.body.classList.add("sidebar-open");

}


function closeStudentSidebar() {

    $("sidebar")?.classList.remove("active");

    $("sidebarOverlay")?.classList.remove("active");

    document.body.classList.remove("sidebar-open");

}


function initializeStudentSidebar() {

    on("menuBtn", "click", openStudentSidebar);

    on("closeSidebarBtn", "click", closeStudentSidebar);

    on("sidebarOverlay", "click", closeStudentSidebar);

    document.querySelectorAll(".sidebar-link").forEach((link) => {

        link.addEventListener("click", () => {

            closeStudentSidebar();

        });

    });

}


/* ============================================================
   PART 4E: LOGOUT
============================================================ */

on("logoutBtn", "click", async () => {

    const button = $("logoutBtn");

    if (button) {
        button.disabled = true;
        button.textContent = "Logging out...";
    }

    try {

        await signOut(auth);

        window.location.replace("./auth.html");

    } catch (error) {

        console.error("Logout error:", error);

        safeAlert("Logout failed. Please try again.");

        if (button) {
            button.disabled = false;
            button.textContent = "Logout";
        }

    }

});

/* ============================================================
   PART 4F: DASHBOARD DATE
============================================================ */

function displayDashboardDate() {

    const element = $("dashboardDate");

    if (!element) return;

    element.textContent = new Date().toLocaleDateString(
        "en-NG",
        {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric"
        }
    );

}


/* ============================================================
   PART 4G: CURRENT YEAR
============================================================ */

const yearElement = $("currentYear");

if (yearElement) {

    yearElement.textContent = new Date().getFullYear();

}


/* ============================================================
   PART 4H: INITIALIZE REMAINING FEATURES
============================================================ */

function initializeRemainingDashboardFeatures() {

    initializeThemeToggle();

    initializeStudentSidebar();

    displayDashboardDate();

    displayStudentProfile();

    initializeLearnSphereAI();

}
/* ============================================================
   FINAL SECTION: FIREBASE AUTHENTICATION
============================================================ */

onAuthStateChanged(auth, async (user) => {

    if (!user) {
        window.location.href = "login.html";
        return;
    }

    if (dashboardInitialized) return;

    dashboardInitialized = true;

    currentStudent = {
    uid: user.uid,
    email: user.email || "",
    fullName: user.displayName || "",
    displayName: user.displayName || ""
};

    try {

        console.log("Loading LearnSphere student dashboard...");

      // Load student profile without stopping dashboard initialization
// Load student profile from Firestore

try {
    const userRef = doc(db, "users", user.uid);
    const studentRef = doc(db, "students", user.uid);

    const [userSnapshot, studentSnapshot] = await Promise.all([
        getDoc(userRef),
        getDoc(studentRef)
    ]);

    if (userSnapshot.exists()) {
        currentStudent = {
            ...currentStudent,
            ...userSnapshot.data(),
            uid: user.uid
        };
    }

    if (studentSnapshot.exists()) {
        currentStudent = {
            ...currentStudent,
            ...studentSnapshot.data(),
            uid: user.uid
        };
    }

    console.log("Student profile data:", currentStudent);
    console.log("Student academic level:", currentStudent.level);

} catch (profileError) {
    console.warn(
        "Student profile loading warning:",
        profileError.message
    );
}

        // Load student information
        loadStudentInformation();

        // Load main dashboard data
        await loadAllStudentData();

    

        // Initialize additional features
        initializeThemeToggle();
        displayDashboardDate();
        await initializeLearnSphereAI();

        // Load other sections if their functions exist
        if (typeof displayStudentResults === "function") {
            displayStudentResults();
        }

        if (typeof displayStudentCertificates === "function") {
            displayStudentCertificates();
        }

        if (typeof displayStudentAnnouncements === "function") {
            displayStudentAnnouncements();
        }

        console.log("LearnSphere dashboard initialized successfully.");

    } catch (error) {

        console.error("Dashboard initialization error:", error);

        dashboardInitialized = false;

    }

});
/* ============================================================
   SAVE AND SUBMIT PAST QUESTION ANSWERS
============================================================ */

document.addEventListener("click", async event => {

    const saveButton = event.target.closest(
        "#savePastQuestionBooklet"
    );

    const submitButton = event.target.closest(
        "#submitPastQuestionBooklet"
    );

    if (!saveButton && !submitButton) return;

    const group = window.activePastQuestionBookletGroup;

    if (!group) {
        alert("Unable to identify this answer booklet.");
        return;
    }

    if (submitButton) {

        const confirmed = confirm(
            "Are you sure you want to submit your answers? You should review them before submitting."
        );

        if (!confirmed) return;

    }

    try {

        if (saveButton) {
            saveButton.disabled = true;
            saveButton.textContent = "Saving...";
        }

        if (submitButton) {
            submitButton.disabled = true;
            submitButton.textContent = "Submitting...";
        }

        const status = submitButton ? "submitted" : "saved";

        await savePastQuestionBooklet(group, status);

        alert(
            submitButton
                ? "Your answer booklet has been submitted successfully."
                : "Your answers have been saved successfully."
        );

    } catch (error) {

       console.error("Answer booklet error:", error);
console.error("Error code:", error.code);
console.error("Error message:", error.message);

        alert("Unable to save your answers. Please try again.");

    } finally {

        if (saveButton) {
            saveButton.disabled = false;
            saveButton.innerHTML =
                '<i class="fa-solid fa-floppy-disk"></i> Save Answers';
        }

        if (submitButton) {
            submitButton.disabled = false;
            submitButton.innerHTML =
                '<i class="fa-solid fa-paper-plane"></i> Submit Answers';
        }

    }

});
// ==========================================
// ACHIEVEMENT NOTIFICATION QUEUE
// ==========================================

let achievementToastQueue = [];
let isAchievementToastVisible = false;


// ADD ACHIEVEMENT TO QUEUE
function showAchievementToast(achievement) {

    achievementToastQueue.push(achievement);

    displayNextAchievementToast();
}


// DISPLAY NEXT NOTIFICATION
function displayNextAchievementToast() {

    if (isAchievementToastVisible) return;

    if (achievementToastQueue.length === 0) return;

    const toast = document.getElementById("achievementUnlockToast");
    const title = document.getElementById("achievementToastTitle");
    const description = document.getElementById("achievementToastDescription");

    if (!toast || !title || !description) return;

    const achievement = achievementToastQueue.shift();

    title.textContent = achievement.title;
    description.textContent = achievement.description;

    isAchievementToastVisible = true;

    toast.classList.add("show");
    // Play achievement celebration sound
playAchievementSound();

    clearTimeout(window.achievementToastTimer);

    window.achievementToastTimer = setTimeout(() => {
        closeAchievementToast();
    }, 6000);
}


// CLOSE CURRENT NOTIFICATION
function closeAchievementToast() {

    const toast = document.getElementById("achievementUnlockToast");

    if (!toast || !isAchievementToastVisible) return;

    clearTimeout(window.achievementToastTimer);

    toast.classList.remove("show");

    isAchievementToastVisible = false;

    setTimeout(() => {
        displayNextAchievementToast();
    }, 400);
}


// MAKE FUNCTIONS ACCESSIBLE
window.showAchievementToast = showAchievementToast;
window.closeAchievementToast = closeAchievementToast;
// ==========================================
// ACHIEVEMENT UNLOCK SOUND EFFECT
// ==========================================

async function playAchievementSound() {

    // Check whether achievement sound is enabled
    if (localStorage.getItem("achievementSoundEnabled") === "false") {
        return;
    }

    try {

        const AudioContext = window.AudioContext || window.webkitAudioContext;

        if (!AudioContext) return;

        // Reuse the existing AudioContext
        if (!window.achievementAudioContext) {
            window.achievementAudioContext = new AudioContext();
        }

        const audioContext = window.achievementAudioContext;

        // Resume audio if the browser suspended it
        if (audioContext.state === "suspended") {
            await audioContext.resume();
        }

        const oscillator = audioContext.createOscillator();
        const gainNode = audioContext.createGain();

        oscillator.connect(gainNode);
        gainNode.connect(audioContext.destination);

        oscillator.type = "sine";

        const now = audioContext.currentTime;

        // Three-tone celebration sound
        oscillator.frequency.setValueAtTime(659, now);
        oscillator.frequency.setValueAtTime(784, now + 0.15);
        oscillator.frequency.setValueAtTime(1046, now + 0.30);

        gainNode.gain.setValueAtTime(0.001, now);
        gainNode.gain.linearRampToValueAtTime(0.12, now + 0.05);
        gainNode.gain.setValueAtTime(0.12, now + 0.35);
        gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.65);

        oscillator.start(now);
        oscillator.stop(now + 0.65);

        oscillator.onended = () => {
            oscillator.disconnect();
            gainNode.disconnect();
        };

    } catch (error) {

        console.error("Achievement sound error:", error);

    }
}

window.playAchievementSound = playAchievementSound;
// ==========================================
// ACHIEVEMENT SOUND TOGGLE
// ==========================================

function initializeAchievementSoundToggle() {

    const toggleButton = document.getElementById("achievementSoundToggle");

    if (!toggleButton) return;

    const icon = toggleButton.querySelector("i");
    const text = toggleButton.querySelector("span");

    let soundEnabled = localStorage.getItem("achievementSoundEnabled") !== "false";

    function updateSoundButton() {

        if (soundEnabled) {

            icon.className = "fas fa-volume-up";
            text.textContent = "Sound ON";

            toggleButton.classList.add("sound-enabled");
            toggleButton.classList.remove("sound-disabled");

        } else {

            icon.className = "fas fa-volume-mute";
            text.textContent = "Sound OFF";

            toggleButton.classList.remove("sound-enabled");
            toggleButton.classList.add("sound-disabled");

        }
    }

    updateSoundButton();

    toggleButton.addEventListener("click", () => {

        soundEnabled = !soundEnabled;

        localStorage.setItem(
            "achievementSoundEnabled",
            soundEnabled
        );

        updateSoundButton();

    });

}

initializeAchievementSoundToggle();