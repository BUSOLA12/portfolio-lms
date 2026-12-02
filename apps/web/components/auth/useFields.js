'use client';

// Form state for the auth screens: values, per-field errors keyed the way the
// shared schemas' `fieldErrors` keys them ('guardian.email'), and focus moved
// to the first field that failed.
//
// Validation itself is not here. Each screen runs the same Zod schema the API
// runs (@platform/schemas), so a message shown in the browser is the message
// the endpoint would have returned.

import { useState } from 'react';

function setIn(object, path, value) {
  const [head, ...rest] = path.split('.');
  if (rest.length === 0) return { ...object, [head]: value };
  return { ...object, [head]: setIn(object[head] ?? {}, rest.join('.'), value) };
}

function getIn(object, path) {
  return path.split('.').reduce((current, key) => current?.[key], object);
}

/** `guardian.email` → `register-guardian-email`: a valid, unique element id. */
export function fieldId(form, path) {
  return `${form}-${path.replace(/\./g, '-')}`;
}

export function useFields(form, initial) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState({});

  function value(path) {
    return getIn(values, path) ?? '';
  }

  // Editing a field clears its own error and nobody else's: the reader has
  // acted on that message, not on the others.
  function onChange(path) {
    return (event) => {
      const next = event.target.value;
      setValues((current) => setIn(current, path, next));
      setErrors((current) => {
        if (!(path in current)) return current;
        const rest = { ...current };
        delete rest[path];
        return rest;
      });
    };
  }

  /** Show these errors and move focus to the first one, in `order`. */
  function showErrors(fields, order) {
    setErrors(fields);
    const first = order.find((path) => path in fields);
    if (first) {
      // After React has rendered the message, so the screen reader hears the
      // field with its error attached.
      requestAnimationFrame(() => document.getElementById(fieldId(form, first))?.focus());
    }
  }

  return { values, setValues, value, onChange, errors, setErrors, showErrors };
}
