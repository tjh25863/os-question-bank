# 计算机操作系统复习题库

[打开在线题库](https://tjh25863.github.io/os-question-bank/)

收录题库提供期末卷、课堂测验、课程习题和作业题。原创题库按课程课件第 1 至 7 章编写。每题附参考答案、解题过程和引用节号。页面支持关键词、章节、题型和来源筛选，练习记录及收藏保存在当前浏览器。

## 本地打开

在本目录运行 `python -m http.server 8000`，然后打开 [本地题库](http://localhost:8000/)。网站直接读取 `data/` 下四份题库数据。

## 题库维护

- `data/exams.json` 历年期末卷
- `data/quizzes.json` 课堂测验和课程习题
- `data/homework.json` 课后作业和拓展题
- `data/original.json` 课件重点原创题

题目的 `id` 用于关联答题记录和收藏。`correct` 为正确选项从 0 开始编号的数组。GitHub Pages 从 `main` 分支根目录发布。
