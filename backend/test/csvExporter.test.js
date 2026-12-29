const test = require("node:test");
const assert = require("node:assert/strict");

const {
    escapeCSV,
    generateCourseReport
} = require("../src/utils/csvExporter");

test("should escape commas in CSV values", () => {
    const result = escapeCSV("Hello, World");

    assert.equal(result, '"Hello, World"');
});
test("should escape double quotes inside CSV values", () => {
    const result = escapeCSV('He said "Hello"');

    assert.equal(result, '"He said ""Hello"""');
});
test("should neutralize formula-like string values", () => {
    const dangerousValues = [
        "=1+1",
        "+SUM(A1:A5)",
        "-500",
        "@example"
    ];

    for (const value of dangerousValues) {
        assert.equal(escapeCSV(value), "'" + value);
    }
});

test("should preserve genuine numeric values", () => {
    assert.equal(escapeCSV(-500), "-500");
    assert.equal(escapeCSV(500), "500");
});

test("should protect formula-like values with leading whitespace", () => {
    assert.equal(escapeCSV(" =1+1"), "' =1+1");
    assert.equal(escapeCSV("\t=1+1"), "'\t=1+1");
});
test("should preserve negative numeric values", () => {
    assert.equal(escapeCSV(-500), "-500");
    assert.equal(escapeCSV(-25.75), "-25.75");
});

test("should prevent formula injection in generated CSV reports", () => {
    const courses = [
        {
            id: 1,
            name: "=HYPERLINK(\"https://example.com\")",
            status: "Published",
            totalStudents: 10,
            completedStudents: 5,
            completionPercentage: 50,
            averageLearningTime: 30,
            averageProgress: 75
        }
    ];

    const csv = generateCourseReport(courses);

    assert.ok(csv.includes("'=HYPERLINK"));
    assert.ok(csv.includes("Course ID,Course Name,Status"));
    assert.ok(csv.includes("Published"));
});