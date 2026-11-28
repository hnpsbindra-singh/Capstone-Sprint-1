import { useEffect, useState } from 'react';
import { MdKeyboardArrowUp } from 'react-icons/md';

const ScrollToTop = () => {
  const [visible, setVisible] = useState(false);
  const [hasFab, setHasFab] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setVisible(window.scrollY > 300);
      setHasFab(Boolean(document.querySelector('.fab-button')));
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const scrollUp = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (!visible) return null;

  return (
    <button
      type="button"
      onClick={scrollUp}
      className={`scroll-to-top-btn ${hasFab ? 'has-fab-offset' : ''}`}
      title="Back to top"
      aria-label="Scroll to top"
    >
      <MdKeyboardArrowUp size={22} />
    </button>
  );
};

export default ScrollToTop;
