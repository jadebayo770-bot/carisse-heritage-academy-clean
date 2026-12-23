import { classOptions } from "@/data/site";
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
function clean(value, maxLength) {
    if (typeof value !== "string")
        return "";
    return value.replace(/\s+/g, " ").trim().slice(0, maxLength);
}
function cleanMessage(value, maxLength) {
    if (typeof value !== "string")
        return "";
    return value.trim().slice(0, maxLength);
}
export function isValidEmail(value) {
    return EMAIL_PATTERN.test(value);
}
export function isValidPhone(value) {
    if (!/^[+\d][\d\s().-]*$/.test(value))
        return false;
    const digits = value.replace(/\D/g, "");
    return digits.length >= 7 && digits.length <= 15;
}
export function validateEnquiry(raw) {
    const input = (raw ?? {});
    const errors = {};
    const data = {
        parentName: clean(input.parentName, 120),
        email: clean(input.email, 160).toLowerCase(),
        phone: clean(input.phone, 30),
        studentName: clean(input.studentName, 120),
        desiredClass: clean(input.desiredClass, 60),
        message: cleanMessage(input.message, 2000),
    };
    if (data.parentName.length < 2)
        errors.parentName = "Please enter the parent or guardian's full name.";
    if (!isValidEmail(data.email))
        errors.email = "Please enter a valid email address, for example name@example.com.";
    if (!isValidPhone(data.phone))
        errors.phone = "Please enter a valid phone number with at least 7 digits.";
    if (data.studentName.length < 2)
        errors.studentName = "Please enter the prospective student's name.";
    if (!classOptions.includes(data.desiredClass)) {
        errors.desiredClass = "Please choose a class or select 'Not sure yet'.";
    }
    if (data.message.length < 10)
        errors.message = "Please write a short message of at least 10 characters.";
    if (Object.keys(errors).length > 0)
        return { ok: false, errors };
    return { ok: true, data };
}
export function validateContact(raw) {
    const input = (raw ?? {});
    const errors = {};
    const data = {
        name: clean(input.name, 120),
        email: clean(input.email, 160).toLowerCase(),
        subject: clean(input.subject, 160),
        message: cleanMessage(input.message, 2000),
    };
    if (data.name.length < 2)
        errors.name = "Please enter your full name.";
    if (!isValidEmail(data.email))
        errors.email = "Please enter a valid email address, for example name@example.com.";
    if (data.subject.length < 3)
        errors.subject = "Please enter a short subject for your message.";
    if (data.message.length < 10)
        errors.message = "Please write a message of at least 10 characters.";
    if (Object.keys(errors).length > 0)
        return { ok: false, errors };
    return { ok: true, data };
}
