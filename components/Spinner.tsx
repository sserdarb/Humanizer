
import React from 'react';

interface SpinnerProps {
  dark?: boolean;
}

const Spinner: React.FC<SpinnerProps> = ({ dark = false }) => {
  const borderColor = dark ? 'border-slate-900' : 'border-white';
  return (
    <div className={`animate-spin rounded-full h-5 w-5 border-b-2 ${borderColor}`}></div>
  );
};

export default Spinner;
