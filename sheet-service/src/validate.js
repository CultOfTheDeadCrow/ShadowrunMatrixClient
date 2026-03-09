'use strict';

/**
 * Validate an SR5 character sheet body.
 * @param {object} sheet
 * @returns {string|null} error message string or null if valid
 */
function validateSheet(sheet) {
  if (!sheet || typeof sheet !== 'object' || Array.isArray(sheet)) {
    return 'Sheet must be a plain object';
  }

  // Validate attributes
  if (!sheet.attributes || typeof sheet.attributes !== 'object' || Array.isArray(sheet.attributes)) {
    return 'Missing required field: attributes';
  }

  for (const [key, value] of Object.entries(sheet.attributes)) {
    if (typeof value !== 'number') {
      return `Attribute "${key}" must be a number`;
    }
  }

  // Validate skills
  if (!Array.isArray(sheet.skills)) {
    return 'Missing required field: skills';
  }

  for (let i = 0; i < sheet.skills.length; i++) {
    const skill = sheet.skills[i];
    if (!skill || typeof skill !== 'object') {
      return `Skill at index ${i} must be an object`;
    }
    if (typeof skill.name !== 'string') {
      return `Skill at index ${i} must have a string "name"`;
    }
    if (typeof skill.rating !== 'number') {
      return `Skill at index ${i} must have a numeric "rating"`;
    }
    if (typeof skill.linked_attr !== 'string') {
      return `Skill at index ${i} must have a string "linked_attr"`;
    }
  }

  // Validate gear
  if (!Array.isArray(sheet.gear)) {
    return 'Missing required field: gear';
  }

  for (let i = 0; i < sheet.gear.length; i++) {
    const item = sheet.gear[i];
    if (!item || typeof item !== 'object') {
      return `Gear at index ${i} must be an object`;
    }
    if (typeof item.name !== 'string') {
      return `Gear at index ${i} must have a string "name"`;
    }
    if (typeof item.notes !== 'string') {
      return `Gear at index ${i} must have a string "notes"`;
    }
  }

  return null;
}

module.exports = { validateSheet };
