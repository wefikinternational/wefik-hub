import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  CourseStatus,
  LearningTargetType,
  LessonCompletionRule,
  LessonType,
  QuestionType,
  QuizUnlockMode,
} from '@prisma/client';

// ── Courses ────────────────────────────────────────────────────────────────

export class CreateCourseDto {
  @IsString() @MaxLength(200) title: string;
  @IsOptional() @IsString() @MaxLength(5000) description?: string;
  @IsOptional() @IsString() @MaxLength(1000) thumbnailUrl?: string;
  @IsOptional() @IsString() @MaxLength(100) category?: string;
  @IsOptional() @IsInt() @Min(0) @Max(100000) estimatedMinutes?: number;
  @IsOptional() @IsBoolean() sequential?: boolean;
  @IsOptional() @IsBoolean() certificateEnabled?: boolean;
}

export class UpdateCourseDto {
  @IsOptional() @IsString() @MaxLength(200) title?: string;
  @IsOptional() @IsString() @MaxLength(5000) description?: string;
  @IsOptional() @IsString() @MaxLength(1000) thumbnailUrl?: string;
  @IsOptional() @IsString() @MaxLength(100) category?: string;
  @IsOptional() @IsInt() @Min(0) @Max(100000) estimatedMinutes?: number;
  @IsOptional() @IsBoolean() sequential?: boolean;
  @IsOptional() @IsBoolean() certificateEnabled?: boolean;
  @IsOptional() @IsEnum(CourseStatus) status?: CourseStatus;
}

export class ModuleDto {
  @IsString() @MaxLength(200) title: string;
}

export class ReorderModuleDto {
  @IsUUID() id: string;
  @IsArray() @IsUUID('all', { each: true }) lessonIds: string[];
}

export class ReorderCourseDto {
  @IsArray() @ValidateNested({ each: true }) @Type(() => ReorderModuleDto)
  modules: ReorderModuleDto[];
}

export class LessonDto {
  @IsString() @MaxLength(200) title: string;
  @IsEnum(LessonType) type: LessonType;
  @IsOptional() @IsString() @MaxLength(2000) url?: string;
  @IsOptional() @IsString() @MaxLength(100000) content?: string;
  @IsOptional() @IsInt() @Min(0) @Max(86400 * 2) durationSec?: number;
  @IsOptional() @IsEnum(LessonCompletionRule) completionRule?: LessonCompletionRule;
  /** Assignments only: optional score out of maxScore and the mark needed to pass. */
  @IsOptional() @IsInt() @Min(1) @Max(1000) maxScore?: number | null;
  @IsOptional() @IsInt() @Min(0) @Max(1000) passScore?: number | null;
}

export class UpdateLessonDto {
  @IsOptional() @IsString() @MaxLength(200) title?: string;
  @IsOptional() @IsEnum(LessonType) type?: LessonType;
  @IsOptional() @IsString() @MaxLength(2000) url?: string;
  @IsOptional() @IsString() @MaxLength(100000) content?: string;
  @IsOptional() @IsInt() @Min(0) @Max(86400 * 2) durationSec?: number;
  @IsOptional() @IsEnum(LessonCompletionRule) completionRule?: LessonCompletionRule;
  /** Assignments only: optional score out of maxScore and the mark needed to pass. */
  @IsOptional() @IsInt() @Min(1) @Max(1000) maxScore?: number | null;
  @IsOptional() @IsInt() @Min(0) @Max(1000) passScore?: number | null;
  /** Move the lesson to another module of the same course. */
  @IsOptional() @IsUUID() moduleId?: string;
}

// ── Quizzes ────────────────────────────────────────────────────────────────

export class QuizDto {
  @IsString() @MaxLength(200) title: string;
  @IsOptional() @IsString() @MaxLength(5000) description?: string;
  /** Attach to a lesson; omit for a course-level quiz. */
  @IsOptional() @IsUUID() lessonId?: string;
  @IsOptional() @IsInt() @Min(0) @Max(100) passMark?: number;
  @IsOptional() @IsInt() @Min(30) @Max(86400) timeLimitSec?: number;
  @IsOptional() @IsInt() @Min(1) @Max(100) maxAttempts?: number;
  @IsOptional() @IsBoolean() shuffle?: boolean;
  @IsOptional() @IsEnum(QuizUnlockMode) unlockMode?: QuizUnlockMode;
  @IsOptional() @IsBoolean() required?: boolean;
  /** Exam: shuffled, answers never shown, leaving the page is counted. */
  @IsOptional() @IsBoolean() isExam?: boolean;
  @IsOptional() @IsBoolean() revealAnswers?: boolean;
}

export class UpdateQuizDto {
  @IsOptional() @IsString() @MaxLength(200) title?: string;
  @IsOptional() @IsString() @MaxLength(5000) description?: string;
  /** null detaches it to course level */
  @IsOptional() @IsString() lessonId?: string | null;
  @IsOptional() @IsInt() @Min(0) @Max(100) passMark?: number;
  /** 0 = no time limit */
  @IsOptional() @IsInt() @Min(0) @Max(86400) timeLimitSec?: number;
  /** 0 = unlimited */
  @IsOptional() @IsInt() @Min(0) @Max(100) maxAttempts?: number;
  @IsOptional() @IsBoolean() shuffle?: boolean;
  @IsOptional() @IsEnum(QuizUnlockMode) unlockMode?: QuizUnlockMode;
  @IsOptional() @IsBoolean() required?: boolean;
  /** Exam: shuffled, answers never shown, leaving the page is counted. */
  @IsOptional() @IsBoolean() isExam?: boolean;
  @IsOptional() @IsBoolean() revealAnswers?: boolean;
}

export class QuestionOptionDto {
  @IsString() @MaxLength(50) id: string;
  @IsString() @MaxLength(1000) text: string;
}

export class QuestionDto {
  @IsEnum(QuestionType) type: QuestionType;
  @IsString() @MaxLength(5000) text: string;
  @IsOptional() @IsArray() @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => QuestionOptionDto)
  options?: QuestionOptionDto[];
  /** Option ids that are correct, or accepted answers for SHORT. */
  @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) correct: string[];
  @IsOptional() @IsInt() @Min(0) @Max(100) points?: number;
  @IsOptional() @IsString() @MaxLength(5000) explanation?: string;
}

export class SyncQuestionsDto {
  @IsArray() @ArrayMaxSize(500) @ValidateNested({ each: true }) @Type(() => QuestionDto)
  questions: QuestionDto[];
}

export class QuestionBankDto {
  @IsString() @MaxLength(200) name: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
}

export class UpdateQuestionBankDto {
  @IsOptional() @IsString() @MaxLength(200) name?: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
}

export class BankDrawDto {
  @IsUUID() bankId: string;
  @IsInt() @Min(1) @Max(200) count: number;
}

export class QuizDrawsDto {
  @IsArray() @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => BankDrawDto)
  draws: BankDrawDto[];
}

// ── Paths & rules ──────────────────────────────────────────────────────────

export class PathDto {
  @IsString() @MaxLength(200) title: string;
  @IsOptional() @IsString() @MaxLength(5000) description?: string;
  @IsOptional() @IsBoolean() active?: boolean;
  /** Ordered list of course ids. */
  @IsOptional() @IsArray() @ArrayMaxSize(200) @IsUUID('all', { each: true }) courseIds?: string[];
}

export class UpdatePathDto {
  @IsOptional() @IsString() @MaxLength(200) title?: string;
  @IsOptional() @IsString() @MaxLength(5000) description?: string;
  @IsOptional() @IsBoolean() active?: boolean;
  @IsOptional() @IsArray() @ArrayMaxSize(200) @IsUUID('all', { each: true }) courseIds?: string[];
}

export class RuleDto {
  @IsOptional() @IsString() @MaxLength(200) name?: string;
  @IsEnum(LearningTargetType) targetType: LearningTargetType;
  @IsOptional() @IsUUID() targetId?: string;
  @IsOptional() @IsUUID() courseId?: string;
  @IsOptional() @IsUUID() pathId?: string;
  @IsOptional() @IsBoolean() mandatory?: boolean;
  @IsOptional() @IsInt() @Min(1) @Max(3650) dueInDays?: number;
  @IsOptional() @IsBoolean() active?: boolean;
}

export class UpdateRuleDto {
  @IsOptional() @IsString() @MaxLength(200) name?: string;
  @IsOptional() @IsEnum(LearningTargetType) targetType?: LearningTargetType;
  @IsOptional() @IsString() targetId?: string | null;
  @IsOptional() @IsString() courseId?: string | null;
  @IsOptional() @IsString() pathId?: string | null;
  @IsOptional() @IsBoolean() mandatory?: boolean;
  /** 0 = no due date */
  @IsOptional() @IsInt() @Min(0) @Max(3650) dueInDays?: number;
  @IsOptional() @IsBoolean() active?: boolean;
}

// ── Enrollments & grading ──────────────────────────────────────────────────

export class ManualEnrollDto {
  @IsUUID() courseId: string;
  @IsArray() @ArrayMaxSize(1000) @IsUUID('all', { each: true }) employeeIds: string[];
  @IsOptional() @IsDateString() dueAt?: string;
  @IsOptional() @IsBoolean() mandatory?: boolean;
}

export class UpdateEnrollmentDto {
  /** ISO date; empty string clears the due date */
  @IsOptional() @IsString() dueAt?: string;
  @IsOptional() @IsBoolean() mandatory?: boolean;
}

export class ReviewProofDto {
  @IsBoolean() approve: boolean;
  @IsOptional() @IsString() @MaxLength(2000) note?: string;
}

export class EnrollmentFilterDto {
  @IsOptional() @IsUUID() courseId?: string;
  @IsOptional() @IsUUID() employeeId?: string;
  @IsOptional() @IsUUID() departmentId?: string;
  @IsOptional() @IsIn(['NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'OVERDUE', 'REVOKED'])
  status?: string;
  @IsOptional() @IsString() @MaxLength(100) search?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(500) limit?: number;
}

export class ActivityFilterDto {
  @IsOptional() @IsUUID() courseId?: string;
  @IsOptional() @IsUUID() employeeId?: string;
  @IsOptional() @IsUUID() enrollmentId?: string;
  @IsOptional() @IsString() @MaxLength(100) search?: string;
  @IsOptional() @IsDateString() from?: string;
  @IsOptional() @IsDateString() before?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(200) limit?: number;
}

// ── Learner ────────────────────────────────────────────────────────────────

export class VideoProgressDto {
  /** Played ranges since the last report, in seconds: [[start, end], ...] */
  @IsArray() @ArrayMaxSize(500) segments: number[][];
  @IsOptional() @IsNumber() @Min(0) positionSec?: number;
  /** Duration reported by the player; used only when the lesson has none. */
  @IsOptional() @IsNumber() @Min(0) durationSec?: number;
}

export class LessonNoteDto {
  @IsString() @MaxLength(20000) text: string;
}

export class ProofLinkDto {
  @IsOptional() @IsString() @MaxLength(2000) url?: string;
  @IsOptional() @IsString() @MaxLength(2000) note?: string;
}

export class SaveAnswersDto {
  /** { [questionId]: string[] } — option ids, or [text] for SHORT */
  @IsObject() answers: Record<string, string[]>;
}

export class CertificateFilterDto {
  @IsOptional() @IsUUID() courseId?: string;
  @IsOptional() @IsUUID() employeeId?: string;
  @IsOptional() @IsString() @MaxLength(100) search?: string;
}

export class RevokeCertificateDto {
  @IsString() @MaxLength(500) reason: string;
}

// ── Assignments ────────────────────────────────────────────────────────────

export class AssignmentSubmitDto {
  @IsOptional() @IsString() @MaxLength(20000) text?: string;
  @IsOptional() @IsString() @MaxLength(2000) url?: string;
}

export class GradeSubmissionDto {
  @IsBoolean() pass: boolean;
  @IsOptional() @IsInt() @Min(0) @Max(1000) score?: number;
  @IsOptional() @IsString() @MaxLength(5000) feedback?: string;
}
