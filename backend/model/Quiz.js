import mongoose from 'mongoose';

const questionSchema = new mongoose.Schema({
     question: {
        type: String,
        required: true,
        trim: true
    },
    options: {
        type: [String],
        required: true,
        validate: {
            validator: v =>
                v.length === 4 && v.every(opt => opt?.trim()),
            message: "Each question must contain 4 valid options"
        }
    },
    answerKey: {
        type: String,
        enum: ["A", "B", "C", "D"],
        required: true
    },
    explanation: {
        type: String,
        default: "",
        trim: true
    }
});
questionSchema.virtual("answerText").get(function () {
    const map = { A: 0, B: 1, C: 2, D: 3 };
    return this.options[map[this.answerKey]];
});

// Per-quiz configuration. Defaults are backward-compatible: existing quizzes
// (which have no settings stored) are treated as anti-cheating disabled and
// Instant result declaration, i.e. exactly their current behaviour.
const settingsSchema = new mongoose.Schema({
    antiCheating: {
        enabled: { type: Boolean, default: false },
        maxViolations: { type: Number, default: 3, min: 1, max: 50 },
        warningEnabled: { type: Boolean, default: true },
        autoSubmitOnLimit: { type: Boolean, default: true },
        fullscreenRequired: { type: Boolean, default: false },
    },
    resultVisibility: {
        mode: {
            type: String,
            enum: ["instant", "scheduled", "admin_only"],
            default: "instant",
        },
        declarationAt: { type: Date, default: null },
    },
}, { _id: false });

const quizSchema = new mongoose.Schema({
     technology: {
        type: String,
        required: true,
        trim: true,
        lowercase: true
    },
    level: {
        type: String,
        enum: ["Basic", "Intermediate", "Advanced"],
        required: true
    },
    timeLimit: {
        type: Number,
        required: true,
        min: 1
    },
    questions: {
        type: [questionSchema],
        required: true
    },
    totalQuestions: Number,
    createdBy: {
        type: String,
        required: true
    },
    settings: {
        type: settingsSchema,
        default: () => ({}),
    },
},{timestamps:true});
quizSchema.index({technology: 1, level: 1},{unique: true});
export default mongoose.models.Quiz || mongoose.model("Quiz", quizSchema);
