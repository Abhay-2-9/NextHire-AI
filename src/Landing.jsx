import React, { useEffect, useRef } from 'react';
import montage from './assets/montage.webp';
import {
  BriefcaseBusiness,
  ClipboardCheck,
  MessagesSquare,
  ArrowRight,
  FileText,
  CalendarDays,
  GraduationCap,
} from 'lucide-react';
const features = [
  [
    'jobs',
    BriefcaseBusiness,
    'Job Tracker',
    'Save a role, track its status and set a reminder for your next interview.',
  ],
  [
    'resume',
    ClipboardCheck,
    'Resume Lab',
    'Check the evidence in your resume before you send your application.',
  ],
  [
    'practice',
    MessagesSquare,
    'Mock Interview',
    'Practice explaining your experience, one question at a time.',
  ],
];
function Cube({ Icon, n }) {
  return (
    <div className="orbit" style={{ '--i': n }} aria-hidden="true">
      <div className="cube">
        {Array.from({ length: 6 }, (_, j) => (
          <span key={j}>
            <Icon />
          </span>
        ))}
      </div>
    </div>
  );
}
export default function Landing({ signedIn }) {
  const lower = useRef();
  useEffect(() => {
    const observer = new IntersectionObserver((entries) =>
      entries.forEach((e) => e.target.classList.toggle('in-view', e.isIntersecting)),
    );
    observer.observe(lower.current);
    return () => observer.disconnect();
  }, []);
  return (
    <>
      <div className="landing-art" aria-hidden="true">
        <img className="backdrop" alt="" fetchPriority="high" src={montage} />
      </div>
      <div className="intro">
        <div className="hero">
          <h1 aria-label="Find Your Role. Get Interview Ready. Land the Job.">
            {['Find Your Role', 'Get Interview Ready', 'Land the Job'].map((line) => (
              <span className="stripe" key={line} data-word={line}>
                {line}
              </span>
            ))}
          </h1>
        </div>
        <div className="frame">
          <p>
            NextHire AI helps you prepare for the job you want. Track applications,{' '}
            <a href="#resume">tailor your resume</a> and practice{' '}
            <a href="#practice">role-specific interview questions</a>. Get feedback on your answers
            and know what to work on next.
          </p>
        </div>
      </div>
      <section className="explore" ref={lower}>
        {[BriefcaseBusiness, FileText, CalendarDays, GraduationCap].map((Icon, n) => (
          <Cube key={n} Icon={Icon} n={n} />
        ))}
        <h2 className="stripe" data-word="Your next interview">
          Your next interview
        </h2>
        <p>Start with a role and bring your preparation together in one place.</p>
        <a className="rainbow" href="#dashboard">
          {signedIn ? 'My dashboard' : 'Explore the dashboard'} <ArrowRight />
        </a>
        <div className="features">
          {features.map(([key, Icon, title, body]) => (
            <a key={key} href={'#' + key}>
              <h3>
                <Icon />
                {title}
              </h3>
              {body}
            </a>
          ))}
        </div>
      </section>
    </>
  );
}
