# Security

Spices are data. The engine reads them with its own small parser (`engine/expr.js`), never with `eval`, and the website forbids inline code. A spice must not be able to run code, read files, go online or freeze the page.

If you find a way around that, please don't open a public issue. Use **Report a vulnerability** on the [Security tab](https://github.com/matrixlolz/clipspice/security) and describe the file that does it.
