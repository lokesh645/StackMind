const test = require('node:test');
const assert = require('node:assert/strict');
const { detectLanguageFromCode } = require('../utils/languageDetection');

test('detectLanguageFromCode identifies representative languages accurately', () => {
  const samples = [
    {
      expected: 'javascript',
      code: `import React from 'react';
const sum = (a, b) => a + b;
console.log(sum(2, 3));`,
    },
    {
      expected: 'typescript',
      code: `interface User {
  id: string;
  age: number;
}
const greet = (user: User): string => user.id;`,
    },
    {
      expected: 'python',
      code: `import math
def circle_area(radius):
    return math.pi * radius * radius

if __name__ == '__main__':
    print(circle_area(5))`,
    },
    {
      expected: 'java',
      code: `import java.util.*;
public class Main {
    public static void main(String[] args) {
        System.out.println("Hello");
    }
}`,
    },
    {
      expected: 'cpp',
      code: `#include <iostream>
#include <vector>
using namespace std;
int main() {
    vector<int> nums = {1, 2, 3};
    cout << nums.size() << endl;
    return 0;
}`,
    },
    {
      expected: 'go',
      code: `package main
import (
    "fmt"
)
func main() {
    msg := "hello"
    fmt.Println(msg)
}`,
    },
    {
      expected: 'rust',
      code: `use std::collections::HashMap;
fn main() {
    let mut map = HashMap::new();
    map.insert("a", 1);
    println!("{:?}", map);
}`,
    },
    {
      expected: 'sql',
      code: `CREATE TABLE users (id INT, email VARCHAR(255));
SELECT id, email FROM users WHERE id > 10;`,
    },
  ];

  for (const { expected, code } of samples) {
    const result = detectLanguageFromCode(code);
    assert.equal(result.language, expected, `Expected ${expected} but got ${result.language}`);
    assert.ok(result.score >= 2);
  }
});

test('detectLanguageFromCode returns null for very short or empty input', () => {
  assert.deepEqual(detectLanguageFromCode(''), { language: null, score: 0 });
  assert.deepEqual(detectLanguageFromCode('const x=1;'), { language: null, score: 0 });
});
