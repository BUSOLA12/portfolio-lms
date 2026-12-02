'use client';

// A password Input with a Show / Hide toggle. On a phone keyboard a mistyped
// password is easy to make and impossible to see, and showing it is the
// cheapest fix there is.
//
// Takes exactly what Field hands an Input — id, aria-describedby, invalid — so
// it slots into a Field the same way.

import { useState } from 'react';

import { Input } from '../elements/Input/Input.js';
import styles from './PasswordInput.module.css';

export function PasswordInput(props) {
  const [visible, setVisible] = useState(false);

  return (
    <div className={styles.wrap}>
      <Input {...props} type={visible ? 'text' : 'password'} className={styles.input} />
      <button
        type="button"
        className={styles.toggle}
        onClick={() => setVisible((shown) => !shown)}
        aria-pressed={visible}
        aria-controls={props.id}
        aria-label={visible ? 'Hide password' : 'Show password'}
      >
        {visible ? 'Hide' : 'Show'}
      </button>
    </div>
  );
}
