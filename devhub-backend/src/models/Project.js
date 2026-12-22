const mongoose = require("mongoose");
const { urlField, uniqueList, jsonOptions } = require("../utils/schemaHelpers");

const DIFFICULTIES = ["Beginner", "Intermediate", "Advanced"];

const projectSchema = new mongoose.Schema(
    {
        title: {
            type: String,
            required: [true, "Title is required."],
            trim: true,
            minlength: [3, "Title must be at least 3 characters."],
            maxlength: [60, "Title must be 60 characters or fewer."]
        },
        description: {
            type: String,
            required: [true, "Description is required."],
            trim: true,
            minlength: [10, "Description must be at least 10 characters."],
            maxlength: [200, "Description must be 200 characters or fewer."]
        },
        technologies: {
            type: [{ type: String, trim: true, maxlength: [30, "Each technology must be 30 characters or fewer."] }],
            default: [],
            validate: [
                { validator: (list) => list.length >= 1, message: "Add at least one technology." },
                { validator: (list) => list.length <= 15, message: "You can list up to 15 technologies." }
            ]
        },
        difficulty: {
            type: String,
            required: [true, "Difficulty is required."],
            enum: { values: DIFFICULTIES, message: "Difficulty must be Beginner, Intermediate or Advanced." }
        },
        githubUrl: urlField("GitHub link"),
        liveDemo: urlField("Live demo link"),
        // Public path of the uploaded image, written only by the server (never by the request body)
        thumbnail: {
            type: String,
            default: "",
            validate: {
                validator: (value) => value === "" || /^\/uploads\/projects\/[a-f0-9-]{36}\.(jpg|png|webp)$/.test(value),
                message: "Invalid thumbnail path."
            }
        },
        // Users who liked this project. The API reports the count as "likes".
        likes: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
        author: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: [true, "Author is required."],
            index: true
        }
    },
    { timestamps: true, toJSON: jsonOptions } // adds createdAt and updatedAt
);

projectSchema.index({ createdAt: -1 });

projectSchema.pre("validate", function () {
    this.technologies = uniqueList(this.technologies);
});

module.exports = mongoose.model("Project", projectSchema);
module.exports.DIFFICULTIES = DIFFICULTIES;
