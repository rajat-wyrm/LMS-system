const test = require("node:test");
const assert = require("node:assert/strict");

const { escapeCSV } = require("../src/utils/csvExporter");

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