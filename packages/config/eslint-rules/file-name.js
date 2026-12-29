const path = require("node:path");

const word = "[a-z0-9]+(?:-[a-z0-9]+)*";
// Dots separate suffixes, as in stat-card.web.test.tsx. Expo Router uses _layout and +not-found.
const fileName = new RegExp(`^[_+]?${word}(?:\\.${word})*$`);

module.exports = {
  meta: {
    type: "suggestion",
    schema: [],
    messages: { kebabCase: "Name this file in kebab-case: '{{name}}'." },
  },
  create: (context) => ({
    Program(node) {
      const name = path.basename(context.filename);
      if (!fileName.test(name)) {
        context.report({ node, messageId: "kebabCase", data: { name } });
      }
    },
  }),
};
