import React from 'react';
import { useNavigate } from 'react-router-dom';
import { FaArrowLeft } from 'react-icons/fa';
import CustomButton from '../Button/Button';
import { useSafeBack } from '../../../providers/NavigationHistoryProvider';

interface BackButtonProps {
  /** Optional path to navigate to. If not provided, it will go back in history. */
  to?: string;
  /** Text to display on the button. Defaults to "Back". */
  text?: string;
  /** Additional custom Tailwind classes */
  className?: string;
  /** Optional custom onClick handler (e.g., to intercept unsaved changes) */
  onClick?: () => void;
}

const BackButton: React.FC<BackButtonProps> = ({
  to,
  text = "Back",
  className = "",
  onClick,
}) => {
  const navigate = useNavigate();
  const { goBack } = useSafeBack();

  const handleBack = () => {
    if (onClick) {
      onClick();
    } else if (to) {
      navigate(to);
    } else {
      goBack();
    }
  };

  return (
    <CustomButton
      variant='secondary'
      text={text}
      icon={FaArrowLeft}
      onClick={handleBack}
      className={`whitespace-nowrap shrink-0 text-xs sm:text-sm ${className}`}
    />
  );
};

export default BackButton;
